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

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);

    try {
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
