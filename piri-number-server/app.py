"""PiriNumber: authenticated, owner-only SMS connectivity check."""
import json
import os
import re
import secrets
import time
from threading import Lock

ORIGIN = "https://professorakarinygeo-cloud.github.io"
PROJECT = "piriquito-records-9de28"
LOCK = Lock()
SESSION = {}
LAST_CHECK = 0
TTL = 300

def settings():
    number = os.getenv("PIRI_AUTHORIZED_TEST_NUMBER", "").strip()
    uid = os.getenv("PIRI_ALLOWED_UID", "").strip()
    enabled = os.getenv("PIRI_PROVIDER_APPROVED") == "yes"
    return number, uid, bool(enabled and uid and re.fullmatch(r"\+[1-9][0-9]{7,14}", number))

def authorized(environ, uid):
    header = environ.get("HTTP_AUTHORIZATION", "")
    if not header.startswith("Bearer ") or not uid:
        return False
    try:
        import firebase_admin
        from firebase_admin import auth
        with LOCK:
            try:
                app = firebase_admin.get_app()
            except ValueError:
                app = firebase_admin.initialize_app(options={"projectId": PROJECT})
        decoded = auth.verify_id_token(header[7:], app=app)
        return secrets.compare_digest(str(decoded.get("uid", "")), uid)
    except Exception:
        return False

def matched(messages, expected):
    # Never return or retain unrelated message bodies or sender information.
    return any(isinstance(getattr(m, "text", None), str)
               and secrets.compare_digest(m.text.strip().encode(), expected.encode())
               for m in messages)

def application(environ, start_response):
    global LAST_CHECK
    origin = environ.get("HTTP_ORIGIN")
    headers = [("Content-Type", "application/json; charset=utf-8"),
               ("Cache-Control", "no-store"), ("Vary", "Origin")]
    if origin == ORIGIN:
        headers += [("Access-Control-Allow-Origin", ORIGIN),
                    ("Access-Control-Allow-Headers", "Authorization, Content-Type"),
                    ("Access-Control-Allow-Methods", "GET, POST, OPTIONS")]
    def reply(status, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        start_response(status, headers + [("Content-Length", str(len(body)))])
        return [body]
    if origin and origin != ORIGIN:
        return reply("403 Forbidden", {"error": "Origem não autorizada."})
    path = environ.get("PATH_INFO", "")
    method = environ.get("REQUEST_METHOD", "GET")
    if method == "OPTIONS":
        return reply("200 OK", {})
    number, uid, ready = settings()
    if path == "/health" and method == "GET":
        return reply("200 OK", {"status": "ready" if ready else "disabled"})
    if path not in ("/api/test/start", "/api/test/check") or method != "POST":
        return reply("404 Not Found", {"error": "Rota inexistente."})
    if not ready:
        return reply("503 Service Unavailable", {"error": "Teste real não habilitado."})
    if not authorized(environ, uid):
        return reply("403 Forbidden", {"error": "Conta de teste não autorizada."})
    now = time.monotonic()
    with LOCK:
        if path.endswith("/start"):
            if SESSION.get("expires", 0) > now:
                return reply("200 OK", {"number": number, "phrase": SESSION["phrase"]})
            phrase = "PIRINUMBER TESTE " + secrets.token_hex(12)
            SESSION.update(phrase=phrase, expires=now + TTL, received=False)
            return reply("200 OK", {"number": number, "phrase": phrase})
        if SESSION.get("expires", 0) <= now:
            return reply("409 Conflict", {"error": "Inicie um novo teste."})
        if SESSION.get("received"):
            return reply("200 OK", {"received": True})
        if now - LAST_CHECK < 20:
            return reply("429 Too Many Requests", {"error": "Aguarde 20 segundos antes de atualizar."})
        LAST_CHECK = now
        expected = SESSION["phrase"]
    try:
        import receive_sms
        result = matched(receive_sms.get_messages(phone_number=number[1:]), expected)
    except Exception:
        return reply("502 Bad Gateway", {"error": "Fornecedor indisponível."})
    with LOCK:
        if SESSION.get("phrase") != expected or SESSION.get("expires", 0) <= time.monotonic():
            return reply("409 Conflict", {"error": "Teste expirado."})
        SESSION["received"] = result
    return reply("200 OK", {"received": result})
