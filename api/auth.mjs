import { SignJWT, importPKCS8, createRemoteJWKSet, jwtVerify } from "jose";

const SESSION_DAYS = 30;
const OAUTH_MINUTES = 10;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...extraHeaders },
  });
}

function originOf(request, env) {
  const fromEnv = env.APP_URL && String(env.APP_URL).replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  return new URL(request.url).origin;
}

function isHttps(request) {
  return new URL(request.url).protocol === "https:";
}

function cookie(name, value, request, { maxAge, sameSite = "Lax" }) {
  let s = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=${sameSite}; HttpOnly`;
  if (isHttps(request)) s += "; Secure";
  return s;
}

function clearCookie(name, request, sameSite = "Lax") {
  return cookie(name, "", request, { maxAge: 0, sameSite });
}

function readCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function providers(env) {
  return {
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    apple: Boolean(
      env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY
    ),
  };
}

async function userFromSession(env, request) {
  if (!env.DB) return null;
  const sid = readCookie(request, "se_sid");
  if (!sid) return null;
  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, u.provider
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.expires_at > ?`
  )
    .bind(sid, now)
    .first();
  return row || null;
}

async function createSession(env, request, userId) {
  const id = crypto.randomUUID();
  const expires = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  await env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").bind(
    id,
    userId,
    expires
  ).run();
  return cookie("se_sid", id, request, { maxAge: SESSION_DAYS * 24 * 60 * 60 });
}

async function upsertUser(env, { provider, providerId, email }) {
  const existing = await env.DB.prepare(
    "SELECT id, email, provider FROM users WHERE provider = ? AND provider_id = ?"
  )
    .bind(provider, providerId)
    .first();
  if (existing) {
    if (email && email !== existing.email) {
      await env.DB.prepare("UPDATE users SET email = ? WHERE id = ?").bind(email, existing.id).run();
      existing.email = email;
    }
    return existing;
  }
  const id = crypto.randomUUID();
  const created = Date.now();
  await env.DB.prepare(
    "INSERT INTO users (id, email, provider, provider_id, created_at) VALUES (?, ?, ?, ?, ?)"
  )
    .bind(id, email || null, provider, providerId, created)
    .run();
  return { id, email: email || null, provider };
}

function redirect(url, cookies = []) {
  const headers = new Headers({ Location: url });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
}

async function startOAuth(request, env, provider) {
  const p = providers(env);
  if (!p[provider]) return json({ error: "AUTH_NOT_READY" }, 501);
  const state = crypto.randomUUID();
  const sameSite = provider === "apple" ? "None" : "Lax";
  const cookies = [
    cookie("se_oauth", `${provider}:${state}`, request, {
      maxAge: OAUTH_MINUTES * 60,
      sameSite,
    }),
  ];
  const origin = originOf(request, env);
  if (provider === "google") {
    const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    u.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    u.searchParams.set("redirect_uri", `${origin}/api/auth/google/callback`);
    u.searchParams.set("response_type", "code");
    u.searchParams.set("scope", "openid email profile");
    u.searchParams.set("state", state);
    u.searchParams.set("prompt", "select_account");
    return redirect(u.toString(), cookies);
  }
  const u = new URL("https://appleid.apple.com/auth/authorize");
  u.searchParams.set("client_id", env.APPLE_CLIENT_ID);
  u.searchParams.set("redirect_uri", `${origin}/api/auth/apple/callback`);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("response_mode", "form_post");
  u.searchParams.set("scope", "name email");
  u.searchParams.set("state", state);
  return redirect(u.toString(), cookies);
}

function oauthStateOk(request, provider, state) {
  const raw = readCookie(request, "se_oauth");
  return Boolean(state && raw === `${provider}:${state}`);
}

async function googleCallback(request, env) {
  const origin = originOf(request, env);
  const url = new URL(request.url);
  const err = url.searchParams.get("error");
  if (err) return redirect(`${origin}/?login=denied`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !oauthStateOk(request, "google", state)) {
    return redirect(`${origin}/?login=denied`);
  }
  const body = new URLSearchParams({
    code,
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    redirect_uri: `${origin}/api/auth/google/callback`,
    grant_type: "authorization_code",
  });
  const tok = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const tokens = await tok.json();
  if (!tok.ok || !tokens.access_token) {
    return redirect(`${origin}/?login=denied`);
  }
  const me = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  const profile = await me.json();
  if (!profile.sub) return redirect(`${origin}/?login=denied`);
  const user = await upsertUser(env, {
    provider: "google",
    providerId: profile.sub,
    email: profile.email || null,
  });
  const sid = await createSession(env, request, user.id);
  return redirect(`${origin}/?login=ok`, [sid, clearCookie("se_oauth", request)]);
}

async function appleClientSecret(env) {
  let pem = String(env.APPLE_PRIVATE_KEY).replace(/\\n/g, "\n").trim();
  if (!pem.includes("BEGIN")) {
    pem = `-----BEGIN PRIVATE KEY-----\n${pem}\n-----END PRIVATE KEY-----`;
  }
  const key = await importPKCS8(pem, "ES256");
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: env.APPLE_KEY_ID })
    .setIssuer(env.APPLE_TEAM_ID)
    .setIssuedAt(now)
    .setExpirationTime(now + 86400 * 150)
    .setAudience("https://appleid.apple.com")
    .setSubject(env.APPLE_CLIENT_ID)
    .sign(key);
}

async function appleCallback(request, env) {
  const origin = originOf(request, env);
  let code = "";
  let state = "";
  let idToken = "";
  if (request.method === "POST") {
    const form = await request.formData();
    code = String(form.get("code") || "");
    state = String(form.get("state") || "");
    idToken = String(form.get("id_token") || "");
  } else {
    const url = new URL(request.url);
    code = url.searchParams.get("code") || "";
    state = url.searchParams.get("state") || "";
    idToken = url.searchParams.get("id_token") || "";
  }
  if (!code || !oauthStateOk(request, "apple", state)) {
    return redirect(`${origin}/?login=denied`);
  }
  const secret = await appleClientSecret(env);
  const body = new URLSearchParams({
    client_id: env.APPLE_CLIENT_ID,
    client_secret: secret,
    code,
    grant_type: "authorization_code",
    redirect_uri: `${origin}/api/auth/apple/callback`,
  });
  const tok = await fetch("https://appleid.apple.com/auth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const tokens = await tok.json();
  const jwt = tokens.id_token || idToken;
  if (!tok.ok || !jwt) return redirect(`${origin}/?login=denied`);
  const jwks = createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));
  const { payload } = await jwtVerify(jwt, jwks, {
    issuer: "https://appleid.apple.com",
    audience: env.APPLE_CLIENT_ID,
  });
  const user = await upsertUser(env, {
    provider: "apple",
    providerId: String(payload.sub),
    email: payload.email ? String(payload.email) : null,
  });
  const sid = await createSession(env, request, user.id);
  return redirect(`${origin}/?login=ok`, [
    sid,
    clearCookie("se_oauth", request, "None"),
  ]);
}

async function handleBookGet(env, user) {
  const { results } = await env.DB.prepare(
    "SELECT id, at, concept, final, score FROM pages WHERE user_id = ? ORDER BY at DESC LIMIT 40"
  )
    .bind(user.id)
    .all();
  return json({ pages: results || [] });
}

async function handleBookPost(request, env, user) {
  const body = await request.json().catch(() => ({}));
  const list = Array.isArray(body.pages) ? body.pages : body.page ? [body.page] : [];
  if (!list.length) return json({ error: "EMPTY" }, 400);
  for (const p of list.slice(0, 40)) {
    if (!p || !p.id) continue;
    const concept = String(p.concept || "").slice(0, 400);
    const final = String(p.final || "").slice(0, 20000);
    const score = Math.max(0, Math.min(10, Number(p.score) || 0));
    const at = Number(p.at) || Date.now();
    await env.DB.prepare(
      `INSERT INTO pages (id, user_id, at, concept, final, score)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         concept = excluded.concept,
         final = excluded.final,
         score = excluded.score,
         at = excluded.at
       WHERE pages.user_id = excluded.user_id`
    )
      .bind(p.id, user.id, at, concept, final, score)
      .run();
  }
  return handleBookGet(env, user);
}

export async function dispatchAuth(request, env = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (path === "/api/auth/providers" && method === "GET") {
    return json({ providers: providers(env) });
  }

  if (path === "/api/auth/me" && method === "GET") {
    const user = env.DB ? await userFromSession(env, request) : null;
    return json({ user, providers: providers(env) });
  }

  if (path === "/api/auth/google" && method === "GET") return startOAuth(request, env, "google");
  if (path === "/api/auth/apple" && method === "GET") return startOAuth(request, env, "apple");
  if (path === "/api/auth/google/callback" && method === "GET") {
    if (!env.DB) return json({ error: "AUTH_NOT_READY" }, 501);
    return googleCallback(request, env);
  }
  if (path === "/api/auth/apple/callback" && (method === "GET" || method === "POST")) {
    if (!env.DB) return json({ error: "AUTH_NOT_READY" }, 501);
    try {
      return await appleCallback(request, env);
    } catch {
      return redirect(`${originOf(request, env)}/?login=denied`);
    }
  }

  if (path === "/api/auth/logout" && method === "POST") {
    const sid = readCookie(request, "se_sid");
    if (sid && env.DB) {
      await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
    }
    return json({ ok: true }, 200, {
      "Set-Cookie": clearCookie("se_sid", request),
    });
  }

  if (path === "/api/book" && (method === "GET" || method === "POST")) {
    if (!env.DB) return json({ error: "AUTH_NOT_READY" }, 501);
    const user = await userFromSession(env, request);
    if (!user) return json({ error: "AUTH_DENIED" }, 401);
    if (method === "GET") return handleBookGet(env, user);
    return handleBookPost(request, env, user);
  }

  return json({ error: "NOT_FOUND" }, 404);
}
