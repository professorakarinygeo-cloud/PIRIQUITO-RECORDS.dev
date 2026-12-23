const CAKTO_API = "https://api.cakto.com.br/public_api";
const ALLOWED_ORIGIN = "https://piriquitorecords.devs.surf";

let cachedToken = null;
let cachedTokenExpiresAt = 0;

function corsHeaders(origin) {
  const allowed = origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Idempotency-Key",
    "Vary": "Origin",
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(origin) },
  });
}

async function getAccessToken(env) {
  const now = Date.now();
  if (cachedToken && now < cachedTokenExpiresAt) return cachedToken;

  const body = new URLSearchParams({
    client_id: env.CAKTO_CLIENT_ID,
    client_secret: env.CAKTO_CLIENT_SECRET,
  });

  const response = await fetch(`${CAKTO_API}/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  const payload = await response.json();
  if (!response.ok || !payload.access_token) {
    throw new Error("Não foi possível autenticar na Cakto.");
  }

  cachedToken = payload.access_token;
  cachedTokenExpiresAt = now + Math.max(60, (payload.expires_in || 36000) - 60) * 1000;
  return cachedToken;
}

async function caktoFetch(env, path, init = {}) {
  const token = await getAccessToken(env);
  const headers = new Headers(init.headers || {});
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Content-Type", "application/json");

  let response = await fetch(`${CAKTO_API}${path}`, { ...init, headers });

  if (response.status === 401) {
    cachedToken = null;
    cachedTokenExpiresAt = 0;
    const retryToken = await getAccessToken(env);
    headers.set("Authorization", `Bearer ${retryToken}`);
    response = await fetch(`${CAKTO_API}${path}`, { ...init, headers });
  }
  return response;
}


async function sendPlaqueEmail(request, env, origin) {
  if (!env.RESEND_API_KEY) {
    return json({ ok: false, error: "email_not_configured" }, 503, origin);
  }

  let data;
  try {
    data = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400, origin);
  }

  const idToken = String(data.idToken || "");
  if (!idToken || idToken.length > 5000) {
    return json({ ok: false, error: "missing_token" }, 401, origin);
  }

  const firebase = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
      encodeURIComponent("AIzaSyCwHx0K_0bFYVtZswH_5PUoAfya4724Lmg"),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    },
  );

  if (!firebase.ok) {
    return json({ ok: false, error: "invalid_token" }, 401, origin);
  }

  const authData = await firebase.json();
  const user = authData.users && authData.users[0];
  const uid = String(user && user.localId || "");
  if (!uid || uid !== String(data.artistUid || "")) {
    return json({ ok: false, error: "unauthorized" }, 403, origin);
  }

  const clean = (value, max) => String(value || "").replace(/[\\r\\n\\t]/g, " ").trim().slice(0, max);
  const artistName = clean(data.artistName, 100) || "Artista sem nome";
  const artistEmail = clean(user.email || data.artistEmail, 180);
  const metal = clean(data.metal, 80);
  const nameText = clean(data.nameText, 80);
  const subtitle = clean(data.subtitle, 120);
  const requestId = clean(data.requestId, 80);
  const logoFileName = clean(data.logoFileName, 160);

  if (!metal || !nameText || !requestId) {
    return json({ ok: false, error: "missing_fields" }, 400, origin);
  }

  const email = {
    from: "Piriquito Records <onboarding@resend.dev>",
    to: ["professorakarinygeo@gmail.com"],
    subject: "Pedido de placa personalizada — " + artistName,
    text: [
      "Nova solicitação de placa personalizada — Piriquito Records",
      "",
      "Artista: " + artistName,
      "E-mail da conta: " + (artistEmail || "(não informado)"),
      "Metal escolhido: " + metal,
      "Texto principal: " + nameText,
      "Texto secundário: " + (subtitle || "(não informado)"),
      "Logo enviada: " + (logoFileName || "não"),
      "ID do pedido no Firestore: " + requestId,
      "UID do artista: " + uid,
    ].join("\\n"),
  };

  if (typeof data.logoData === "string" && data.logoData) {
    const match = data.logoData.match(/^data:image\\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/);
    if (!match || data.logoData.length > 600000) {
      return json({ ok: false, error: "invalid_logo" }, 400, origin);
    }
    email.attachments = [{
      filename: "logo-placa-" + requestId + (match[1] === "png" ? ".png" : ".jpg"),
      content: match[2],
    }];
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(email),
  });

  if (!response.ok) {
    return json({ ok: false, error: "email_provider_error" }, 502, origin);
  }

  const sent = await response.json();
  return json({ ok: true, emailId: sent.id }, 200, origin);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);

    try {
      if (url.pathname === "/plaque-request" && request.method === "POST") {
        return await sendPlaqueEmail(request, env, origin);
      }

      if (url.pathname === "/health" && request.method === "GET") {
        return json({ ok: true, service: "piriquito-records-payments" }, 200, origin);
      }

      if (url.pathname === "/products" && request.method === "GET") {
        const response = await caktoFetch(env, "/products/");
        return new Response(await response.text(), {
          status: response.status,
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(origin) },
        });
      }

      if (url.pathname === "/payment-links" && request.method === "POST") {
        const body = await request.text();
        const headers = {};
        const idempotency = request.headers.get("X-Idempotency-Key");
        if (idempotency) headers["X-Idempotency-Key"] = idempotency;

        const response = await caktoFetch(env, "/payment-links/", {
          method: "POST",
          headers,
          body,
        });
        return new Response(await response.text(), {
          status: response.status,
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(origin) },
        });
      }

      if (url.pathname === "/payment" && request.method === "POST") {
        const body = await request.text();
        const headers = {};
        const idempotency = request.headers.get("X-Idempotency-Key");
        if (idempotency) headers["X-Idempotency-Key"] = idempotency;

        const response = await caktoFetch(env, "/payments/", {
          method: "POST",
          headers,
          body,
        });
        return new Response(await response.text(), {
          status: response.status,
          headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(origin) },
        });
      }

      return json({ error: "Rota não encontrada." }, 404, origin);
    } catch (error) {
      return json({ error: error.message || "Erro interno." }, 500, origin);
    }
  },
};
