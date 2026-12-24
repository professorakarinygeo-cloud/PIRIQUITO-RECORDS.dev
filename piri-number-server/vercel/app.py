"""PiriNumber personal connectivity test for serverless Vercel Functions."""
import json
import os
import re
import secrets
import time
from flask import Flask, request, jsonify

app = Flask(__name__)
PROJECT = "piriquito-records-9de28"
ORIGINS = {"https://professorakarinygeo-cloud.github.io",
           "https://piriquito-records-dev.vercel.app"}

def settings():
    number = os.getenv("PIRI_AUTHORIZED_TEST_NUMBER", "").strip()
    uid = os.getenv("PIRI_ALLOWED_UID", "").strip()
    approved = os.getenv("PIRI_PROVIDER_APPROVED") == "yes"
    creds = os.getenv("PIRI_FIREBASE_CREDENTIALS_JSON", "")
    return number, uid, bool(approved and uid and creds and
        re.fullmatch(r"\+[1-9][0-9]{7,14}", number))

@app.before_request
def restrict_origin():
    origin = request.headers.get("Origin")
    if origin and origin not in ORIGINS:
        return jsonify(error="Origem não autorizada."), 403

@app.after_request
def add_headers(response):
    origin = request.headers.get("Origin")
    if origin in ORIGINS:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    response.headers["Vary"] = "Origin"
    response.headers["Cache-Control"] = "no-store"
    return response

@app.get("/")
@app.get("/health")
def health():
    return jsonify(service="PiriNumber", status="ready" if settings()[2] else "disabled",
                   mode="authorized-test-only", twilio="configured" if twilio_settings()[5] else "disabled")

def authorized_db(uid):
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None
    try:
        import firebase_admin
        from firebase_admin import auth, credentials, firestore
        try:
            instance = firebase_admin.get_app()
        except ValueError:
            info = json.loads(os.environ["PIRI_FIREBASE_CREDENTIALS_JSON"])
            if info.get("project_id") != PROJECT:
                return None
            try:
                instance = firebase_admin.initialize_app(credentials.Certificate(info), {"projectId": PROJECT})
            except ValueError:
                instance = firebase_admin.get_app()
        decoded = auth.verify_id_token(header[7:], app=instance)
        if not secrets.compare_digest(str(decoded.get("uid", "")), uid):
            return None
        return firestore.client(app=instance)
    except Exception:
        return None

def matched(messages, expected):
    return any(isinstance(getattr(m, "text", None), str)
               and secrets.compare_digest(m.text.strip().encode(), expected.encode())
               for m in messages)

@app.post("/api/test/start")
def start():
    number, uid, ready = settings()
    if not ready:
        return jsonify(error="Teste real não habilitado."), 503
    db = authorized_db(uid)
    if db is None:
        return jsonify(error="Conta de teste não autorizada."), 403
    from firebase_admin import firestore
    ref = db.collection("pirinumber_private_test").document(uid)
    try:
        @firestore.transactional
        def begin(tx):
            now = time.time()
            data = ref.get(transaction=tx).to_dict() or {}
            if data.get("expires", 0) > now:
                return data["phrase"]
            phrase = "PIRINUMBER TESTE " + secrets.token_hex(12)
            tx.set(ref, {"phrase": phrase, "expires": now + 300,
                         "last_check": data.get("last_check", 0), "received": False})
            return phrase
        return jsonify(number=number, phrase=begin(db.transaction()))
    except Exception:
        return jsonify(error="Armazenamento de teste indisponível."), 503

@app.post("/api/test/check")
def check():
    number, uid, ready = settings()
    if not ready:
        return jsonify(error="Teste real não habilitado."), 503
    db = authorized_db(uid)
    if db is None:
        return jsonify(error="Conta de teste não autorizada."), 403
    from firebase_admin import firestore
    ref = db.collection("pirinumber_private_test").document(uid)
    try:
        @firestore.transactional
        def reserve(tx):
            now = time.time()
            data = ref.get(transaction=tx).to_dict() or {}
            if data.get("expires", 0) <= now:
                return "expired", None
            if data.get("received"):
                return "done", None
            if now - data.get("last_check", 0) < 20:
                return "wait", None
            tx.update(ref, {"last_check": now})
            return "query", data["phrase"]
        state, phrase = reserve(db.transaction())
        if state == "expired":
            return jsonify(error="Inicie um novo teste."), 409
        if state == "done":
            return jsonify(received=True)
        if state == "wait":
            return jsonify(error="Aguarde 20 segundos antes de atualizar."), 429
    except Exception:
        return jsonify(error="Armazenamento de teste indisponível."), 503
    try:
        import receive_sms
        result = matched(receive_sms.get_messages(phone_number=number[1:]), phrase)
    except Exception:
        return jsonify(error="Fornecedor indisponível."), 502
    try:
        @firestore.transactional
        def record(tx):
            data = ref.get(transaction=tx).to_dict() or {}
            if data.get("phrase") != phrase or data.get("expires", 0) <= time.time():
                return False
            tx.update(ref, {"received": result})
            return True
        if not record(db.transaction()):
            return jsonify(error="Teste expirado."), 409
        return jsonify(received=result)
    except Exception:
        return jsonify(error="Armazenamento de teste indisponível."), 503

def twilio_settings():
    phone = os.getenv("PIRI_TWILIO_PHONE", "").strip()
    uid = os.getenv("PIRI_ALLOWED_UID", "").strip()
    account = os.getenv("PIRI_TWILIO_ACCOUNT_SID", "").strip()
    key = os.getenv("PIRI_TWILIO_API_KEY_SID", "").strip()
    secret = os.getenv("PIRI_TWILIO_API_KEY_SECRET", "")
    ready = bool(uid and secret and re.fullmatch(r"\+[1-9][0-9]{7,14}", phone)
                 and re.fullmatch(r"AC[0-9a-fA-F]{32}", account)
                 and re.fullmatch(r"SK[0-9a-fA-F]{32}", key))
    return phone, uid, account, key, secret, ready

def is_twilio_owner(uid):
    header = request.headers.get("Authorization", "")
    if not uid or not header.startswith("Bearer "):
        return False
    try:
        from google.oauth2.id_token import verify_firebase_token
        from google.auth.transport.requests import Request
        claims = verify_firebase_token(header[7:], Request(), audience=PROJECT)
        return (claims.get("iss") == "https://securetoken.google.com/" + PROJECT
                and secrets.compare_digest(str(claims.get("sub", "")), uid))
    except Exception:
        return False

@app.get("/api/twilio/inbox")
def twilio_inbox():
    phone, uid, account, key, secret, ready = twilio_settings()
    if not ready:
        return jsonify(error="Twilio aguardando configuração privada."), 503
    if not is_twilio_owner(uid):
        return jsonify(error="Conta não autorizada."), 403
    try:
        from twilio.rest import Client
        from twilio.http.http_client import TwilioHttpClient
        client = Client(key, secret, account, http_client=TwilioHttpClient(timeout=10))
        numbers = client.incoming_phone_numbers.list(phone_number=phone, limit=1)
        if not numbers or numbers[0].phone_number != phone or not (numbers[0].capabilities or {}).get("sms"):
            return jsonify(error="O número não está habilitado para SMS nesta conta."), 409
        records = client.messages.list(to=phone, limit=20, page_size=20)
        messages = []
        for item in records:
            if item.direction != "inbound" or item.to != phone:
                continue
            stamp = item.date_sent or item.date_created
            messages.append({"id": item.sid, "from": item.from_, "body": item.body or "",
                             "date": stamp.isoformat() if stamp else None})
        return jsonify(number=phone, messages=messages)
    except Exception:
        return jsonify(error="Não foi possível consultar a Twilio. Verifique a chave e o número."), 502
