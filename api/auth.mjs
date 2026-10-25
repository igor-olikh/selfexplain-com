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

function cookieDomain(request) {
  const host = new URL(request.url).hostname;
  if (host === "selfexplain.com" || host.endsWith(".selfexplain.com")) {
    return "selfexplain.com";
  }
  return "";
}

function cookie(name, value, request, { maxAge, sameSite = "Lax" }) {
  let s = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=${sameSite}; HttpOnly`;
  if (isHttps(request)) s += "; Secure";
  const domain = cookieDomain(request);
  if (domain) s += `; Domain=${domain}`;
  return s;
}

function clearCookie(name, request, sameSite = "Lax") {
  return cookie(name, "", request, { maxAge: 0, sameSite });
}

function starLevel(v) {
  const n = v === true ? 1 : Number(v);
  return n === 2 ? 2 : n === 1 ? 1 : 0;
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

async function saveOAuthState(env, provider, state) {
  if (!env.DB) return;
  try {
    await env.DB.prepare(
      "INSERT OR REPLACE INTO oauth_states (state, provider, expires_at) VALUES (?, ?, ?)"
    )
      .bind(state, provider, Date.now() + OAUTH_MINUTES * 60 * 1000)
      .run();
  } catch {
    /* table missing until schema is applied */
  }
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
  await saveOAuthState(env, provider, state);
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
  const redirectUri = `${origin}/api/auth/apple/callback`;
  const cfg = JSON.stringify({
    clientId: env.APPLE_CLIENT_ID,
    redirectUri,
    state,
  });
  const headers = new Headers({ "Content-Type": "text/html; charset=utf-8" });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Apple</title>
<style>
  html,body{margin:0;min-height:100%;background:#0b0d0c;color:#f2ead8;font:16px/1.4 system-ui,sans-serif;display:grid;place-items:center}
  button{color:#f2ead8;background:transparent;font:inherit;cursor:pointer;border:1px solid rgba(242,234,216,.28);padding:12px 22px;border-radius:999px;display:inline-flex;align-items:center;gap:10px}
  button:hover{border-color:#f2ead8}
  svg{width:18px;height:18px}
  p{margin:0 0 18px;color:#b9ae96;text-align:center}
  .err{color:#d97a6c}
</style>
</head>
<body>
  <div>
    <p>selfexplain.com</p>
    <button type="button" id="go">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.37 12.62c.02 2.43 2.13 3.24 2.15 3.25-.02.06-.33 1.14-1.1 2.26-.66.96-1.35 1.92-2.43 1.94-1.06.02-1.4-.63-2.61-.63s-1.59.61-2.59.65c-1.04.04-1.83-1.04-2.5-2-1.37-1.96-2.42-5.54-.99-7.96.71-1.2 1.98-1.96 3.36-1.98 1.05-.02 2.04.71 2.61.71.57 0 1.84-.87 3.11-.74.53.02 2.02.21 2.97 1.61-.08.05-1.77 1.03-1.75 3.09zm-1.87-6.22c.57-.69 1.52-1.21 2.31-1.23.1.93-.27 1.86-.82 2.53-.55.67-1.45 1.19-2.34 1.12-.11-.9.32-1.85.85-2.42z"/></svg>
      Continue with Apple
    </button>
    <p id="msg" hidden class="err"></p>
  </div>
  <script src="https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js"></script>
  <script>
    const cfg = ${cfg};
    const msg = document.getElementById("msg");
    document.getElementById("go").addEventListener("click", async () => {
      msg.hidden = true;
      if (!window.AppleID) { msg.textContent = "Apple script did not load. Try Safari."; msg.hidden = false; return; }
      AppleID.auth.init({ clientId: cfg.clientId, scope: "name email", redirectURI: cfg.redirectUri, state: cfg.state, usePopup: true });
      try {
        const data = await AppleID.auth.signIn();
        const a = (data && data.authorization) || {};
        const f = document.createElement("form");
        f.method = "POST";
        f.action = "/api/auth/apple/callback";
        for (const [n, v] of [["code", a.code], ["id_token", a.id_token], ["state", a.state || cfg.state]]) {
          const i = document.createElement("input");
          i.type = "hidden"; i.name = n; i.value = v || "";
          f.appendChild(i);
        }
        document.body.appendChild(f);
        f.submit();
      } catch (e) {
        msg.textContent = "Closed or blocked. Try again, or open this site in Safari.";
        msg.hidden = false;
      }
    });
  </script>
</body>
</html>`,
    { status: 200, headers }
  );
}

async function appleStartJson(request, env) {
  const p = providers(env);
  if (!p.apple) return json({ error: "AUTH_NOT_READY" }, 501);
  const state = crypto.randomUUID();
  const cookies = [
    cookie("se_oauth", `apple:${state}`, request, {
      maxAge: OAUTH_MINUTES * 60,
      sameSite: "None",
    }),
  ];
  const origin = originOf(request, env);
  await saveOAuthState(env, "apple", state);
  const headers = new Headers({ "Content-Type": "application/json" });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(
    JSON.stringify({
      clientId: env.APPLE_CLIENT_ID,
      redirectUri: `${origin}/api/auth/apple/callback`,
      state,
    }),
    { status: 200, headers }
  );
}

async function oauthStateOk(env, request, provider, state) {
  if (!state) return false;
  const raw = readCookie(request, "se_oauth");
  const cookieOk = raw === `${provider}:${state}`;
  if (!env.DB) return cookieOk;
  try {
    const row = await env.DB.prepare(
      "SELECT provider FROM oauth_states WHERE state = ? AND expires_at > ?"
    )
      .bind(state, Date.now())
      .first();
    const dbOk = Boolean(row && row.provider === provider);
    if (dbOk) {
      await env.DB.prepare("DELETE FROM oauth_states WHERE state = ?").bind(state).run();
    }
    return cookieOk || dbOk;
  } catch {
    return cookieOk;
  }
}

async function googleCallback(request, env) {
  const origin = originOf(request, env);
  const url = new URL(request.url);
  const err = url.searchParams.get("error");
  if (err) return redirect(`${origin}/?login=denied`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !(await oauthStateOk(env, request, "google", state))) {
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
    if (form.get("error")) return redirect(`${origin}/?login=denied`);
    code = String(form.get("code") || "");
    state = String(form.get("state") || "");
    idToken = String(form.get("id_token") || "");
  } else {
    const url = new URL(request.url);
    if (url.searchParams.get("error")) return redirect(`${origin}/?login=denied`);
    code = url.searchParams.get("code") || "";
    state = url.searchParams.get("state") || "";
    idToken = url.searchParams.get("id_token") || "";
  }
  if (!code || !(await oauthStateOk(env, request, "apple", state))) {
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

function pageFromRow(row) {
  let extra = {};
  if (row.grade_json) {
    try {
      extra = JSON.parse(row.grade_json) || {};
    } catch {
      extra = {};
    }
  }
  return {
    id: row.id,
    at: row.at,
    concept: row.concept,
    final: row.final,
    score: Number(row.score) || 0,
    verdict: extra.verdict || "",
    owned: extra.owned || [],
    still_fake: extra.still_fake || [],
    terms: Array.isArray(extra.terms) ? extra.terms.map((x) => String(x).slice(0, 80)).filter(Boolean).slice(0, 8) : [],
    next: extra.next || "",
    chat: Array.isArray(extra.chat) ? extra.chat.slice(0, 40).map(asQa).filter((t) => t.q && t.a) : [],
    pendingQ: String(extra.pendingQ || "").slice(0, 800),
    chatSeed: String(extra.chatSeed || "").slice(0, 800),
    starred: starLevel(extra.starred),
    source: String(extra.source || "").slice(0, 100000),
    sourceUrl: String(extra.sourceUrl || "").slice(0, 500),
    chain: String(extra.chain || "").slice(0, 80) || undefined,
    answer_faults: Array.isArray(extra.answer_faults)
      ? extra.answer_faults.slice(0, 3).map((f) => ({
          id: String(f?.id || "").slice(0, 40),
          kind: String(f?.kind || "").slice(0, 40),
          fault: String(f?.fault || "").slice(0, 400),
        })).filter((f) => f.fault)
      : [],
    quiz: Array.isArray(extra.quiz)
      ? extra.quiz.slice(0, 3).map((q) => ({
          id: String(q?.id || "").slice(0, 40),
          kind: String(q?.kind || "").slice(0, 40),
          prompt: String(q?.prompt || "").slice(0, 800),
          answer: String(q?.answer || "").slice(0, 8000),
        }))
      : [],
    analogy: String(extra.analogy || "").slice(0, 8000),
    altAnalogy: String(extra.altAnalogy || "").slice(0, 4000),
    analogyFb: extra.analogyFb
      ? {
          maps: Array.isArray(extra.analogyFb.maps) ? extra.analogyFb.maps.slice(0, 8).map((x) => String(x).slice(0, 800)) : [],
          breaks: Array.isArray(extra.analogyFb.breaks) ? extra.analogyFb.breaks.slice(0, 8).map((x) => String(x).slice(0, 800)) : [],
          question: String(extra.analogyFb.question || "").slice(0, 800),
          usable: Boolean(extra.analogyFb.usable),
        }
      : null,
    young: Array.isArray(extra.young)
      ? extra.young.slice(0, 6).map(asQa).filter((t) => t.q || t.a)
      : [],
    masteryEvidence: Array.isArray(extra.masteryEvidence)
      ? extra.masteryEvidence
          .slice(0, 3)
          .map((x) => String(x).slice(0, 400))
          .filter(Boolean)
      : [],
    checkQuestion: String(extra.checkQuestion || "").slice(0, 800),
  };
}

function asQa(t) {
  if (!t || typeof t !== "object") return { q: "", a: "" };
  if (t.q || t.a) return { q: String(t.q || "").slice(0, 800), a: String(t.a || "").slice(0, 800) };
  return { q: "", a: "" };
}

async function handleBookGet(env, user) {
  const { results } = await env.DB.prepare(
    "SELECT id, at, concept, final, score, grade_json FROM pages WHERE user_id = ? ORDER BY at DESC LIMIT 40"
  )
    .bind(user.id)
    .all();
  return json({ pages: (results || []).map(pageFromRow) });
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
    let sourceUrl = clip(p.sourceUrl, 500);
    if (!sourceUrl) {
      const prev = await env.DB.prepare(
        "SELECT grade_json FROM pages WHERE id = ? AND user_id = ?"
      )
        .bind(p.id, user.id)
        .first();
      if (prev?.grade_json) {
        try {
          const old = JSON.parse(prev.grade_json);
          const oldUrl = clip(old.sourceUrl, 500);
          const sameText =
            oldUrl &&
            String(old.source || "").slice(0, 80) &&
            String(old.source || "").slice(0, 80) === String(p.source || "").slice(0, 80);
          if (sameText) sourceUrl = oldUrl;
        } catch {
          /* keep empty */
        }
      }
    }
    const grade_json = JSON.stringify({
      verdict: String(p.verdict || "").slice(0, 4000),
      owned: Array.isArray(p.owned) ? p.owned.slice(0, 20).map((x) => String(x).slice(0, 400)) : [],
      still_fake: Array.isArray(p.still_fake)
        ? p.still_fake.slice(0, 20).map((x) => String(x).slice(0, 400))
        : [],
      terms: Array.isArray(p.terms)
        ? p.terms.slice(0, 8).map((x) => String(x).slice(0, 80)).filter(Boolean)
        : [],
      next: String(p.next || "").slice(0, 800),
      chat: Array.isArray(p.chat)
        ? p.chat
            .slice(0, 40)
            .map((t) => ({
              q: String(t?.q || "").slice(0, 800),
              a: String(t?.a || "").slice(0, 800),
            }))
            .filter((t) => t.q && t.a)
        : [],
      pendingQ: String(p.pendingQ || "").slice(0, 800),
      chatSeed: String(p.chatSeed || "").slice(0, 800),
      starred: starLevel(p.starred),
      source: clip(p.source, 100000),
      sourceUrl,
      chain: clip(p.chain, 80),
      answer_faults: Array.isArray(p.answer_faults)
        ? p.answer_faults.slice(0, 3).map((f) => ({
            id: clip(f?.id, 40),
            kind: clip(f?.kind, 40),
            fault: clip(f?.fault, 400),
          })).filter((f) => f.fault)
        : [],
      quiz: Array.isArray(p.quiz)
        ? p.quiz.slice(0, 3).map((q) => ({
            id: clip(q?.id, 40),
            kind: clip(q?.kind, 40),
            prompt: clip(q?.prompt, 800),
            answer: clip(q?.answer, 8000),
          }))
        : [],
      analogy: clip(p.analogy, 8000),
      altAnalogy: clip(p.altAnalogy, 4000),
      analogyFb: p.analogyFb
        ? {
            maps: Array.isArray(p.analogyFb.maps) ? p.analogyFb.maps.slice(0, 8).map((x) => clip(x, 800)) : [],
            breaks: Array.isArray(p.analogyFb.breaks) ? p.analogyFb.breaks.slice(0, 8).map((x) => clip(x, 800)) : [],
            question: clip(p.analogyFb.question, 800),
            usable: Boolean(p.analogyFb.usable),
          }
        : null,
      young: Array.isArray(p.young)
        ? p.young.slice(0, 6).map((t) => ({ q: clip(t?.q, 2000), a: clip(t?.a, 8000) })).filter((t) => t.q || t.a)
        : [],
      masteryEvidence: Array.isArray(p.masteryEvidence)
        ? p.masteryEvidence.slice(0, 3).map((x) => clip(x, 400)).filter(Boolean)
        : [],
      checkQuestion: clip(p.checkQuestion, 800),
    });
    await env.DB.prepare(
      `INSERT INTO pages (id, user_id, at, concept, final, score, grade_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         concept = excluded.concept,
         final = excluded.final,
         score = excluded.score,
         at = excluded.at,
         grade_json = excluded.grade_json
       WHERE pages.user_id = excluded.user_id`
    )
      .bind(p.id, user.id, at, concept, final, score, grade_json)
      .run();
  }
  return handleBookGet(env, user);
}

async function ensureRuns(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS runs (
      user_id TEXT PRIMARY KEY,
      run_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )`
  ).run();
}

function clip(s, n) {
  return String(s || "").slice(0, n);
}

export function runMatters(raw) {
  if (!raw || typeof raw !== "object") return false;
  if (raw.grade) return true;
  if (raw.concept) return true;
  if (Array.isArray(raw.concepts) && raw.concepts.length) return true;
  if (Number(raw.stepI) > 0) return true;
  if (String(raw.explanation || "").trim()) return true;
  if (Array.isArray(raw.qa) && raw.qa.length) return true;
  if (String(raw.pendingQ || "").trim()) return true;
  if (Array.isArray(raw.holes) && raw.holes.length) return true;
  if (Array.isArray(raw.compassQs) && raw.compassQs.length) return true;
  if (String(raw.materialNotes || "").trim()) return true;
  if (String(raw.analogy || "").trim()) return true;
  if (String(raw.finalText || "").trim()) return true;
  if (String(raw.source || "").trim()) return true;
  if (String(raw.answer || "").trim()) return true;
  return false;
}

function sanitizeRun(raw) {
  if (!raw || typeof raw !== "object") return null;
  const screen =
    raw.screen === "run" || raw.screen === "book" || raw.screen === "read" || raw.screen === "home"
      ? raw.screen
      : "home";
  const answers = Array.isArray(raw.answers) ? raw.answers.map((x) => clip(x, 8000)) : [];
  while (answers.length < 3) answers.push("");
  return {
    screen,
    source: clip(raw.source, 100000),
    sourceUrl: clip(raw.sourceUrl, 500),
    compassQs: Array.isArray(raw.compassQs)
      ? raw.compassQs.slice(0, 7).map((q, i) => ({
          id: clip(q?.id || `cq${i + 1}`, 40),
          text: clip(q?.text, 500),
          answered: Boolean(q?.answered),
        }))
      : [],
    stepI: Math.min(6, Math.max(0, Number(raw.stepI) || 0)),
    tooBroad: Boolean(raw.tooBroad),
    warning: raw.warning == null ? null : clip(raw.warning, 800),
    concepts: Array.isArray(raw.concepts)
      ? raw.concepts.slice(0, 8).map((c) => ({
          id: clip(c?.id, 40),
          name: clip(c?.name, 200),
          hook: clip(c?.hook, 400),
          size: clip(c?.size, 40),
        }))
      : [],
    terms: Array.isArray(raw.terms) ? raw.terms.slice(0, 8).map((x) => clip(x, 80)).filter(Boolean) : [],
    picked: Array.isArray(raw.picked)
      ? raw.picked.slice(0, 5).map((x) => clip(x, 80)).filter(Boolean)
      : [],
    topicPassages: Array.isArray(raw.topicPassages)
      ? raw.topicPassages.slice(0, 10).map((x) => clip(x, 2000)).filter(Boolean)
      : [],
    concept: raw.concept
      ? {
          id: clip(raw.concept.id, 40),
          name: clip(raw.concept.name, 200),
          hook: clip(raw.concept.hook, 400),
          size: clip(raw.concept.size, 40),
        }
      : null,
    explanation: clip(raw.explanation, 20000),
    qa: Array.isArray(raw.qa)
      ? raw.qa.slice(0, 6).map((t) => ({ q: clip(t?.q, 2000), a: clip(t?.a, 8000) }))
      : [],
    pendingQ: clip(raw.pendingQ, 2000),
    answer: clip(raw.answer, 8000),
    holes: Array.isArray(raw.holes)
      ? raw.holes.slice(0, 20).map((h) => ({
          id: clip(h?.id, 40),
          kind: clip(h?.kind, 40),
          quote: clip(h?.quote, 800),
          why: clip(h?.why, 800),
          look_for: clip(h?.look_for, 800),
          in_text: clip(h?.in_text, 2000),
        }))
      : [],
    gapSummary: clip(raw.gapSummary, 2000),
    solid: Boolean(raw.solid),
    passages: Array.isArray(raw.passages)
      ? raw.passages.slice(0, 20).map((p) => ({
          hole_id: p?.hole_id == null ? null : clip(p.hole_id, 40),
          quote: clip(p?.quote, 2000),
          pointer: clip(p?.pointer, 400),
        }))
      : [],
    materialNotes: clip(raw.materialNotes, 20000),
    analogy: clip(raw.analogy, 8000),
    altAnalogy: clip(raw.altAnalogy, 4000),
    analogyFb: raw.analogyFb
      ? {
          maps: Array.isArray(raw.analogyFb.maps)
            ? raw.analogyFb.maps.slice(0, 8).map((x) => clip(x, 800))
            : [],
          breaks: Array.isArray(raw.analogyFb.breaks)
            ? raw.analogyFb.breaks.slice(0, 8).map((x) => clip(x, 800))
            : [],
          question: clip(raw.analogyFb.question, 800),
          usable: Boolean(raw.analogyFb.usable),
        }
      : null,
    finalText: clip(raw.finalText, 20000),
    questions: Array.isArray(raw.questions)
      ? raw.questions.slice(0, 3).map((q) => ({
          id: clip(q?.id, 40),
          kind: clip(q?.kind, 40),
          prompt: clip(q?.prompt, 800),
        }))
      : [],
    answers: answers.slice(0, 3),
    grade: raw.grade
      ? {
          score: Math.max(0, Math.min(10, Number(raw.grade.score) || 0)),
          verdict: clip(raw.grade.verdict, 4000),
          owned: Array.isArray(raw.grade.owned)
            ? raw.grade.owned.slice(0, 20).map((x) => clip(x, 400))
            : [],
          still_fake: Array.isArray(raw.grade.still_fake)
            ? raw.grade.still_fake.slice(0, 20).map((x) => clip(x, 400))
            : [],
          next: clip(raw.grade.next, 800),
        }
      : null,
    readingId: raw.readingId ? clip(raw.readingId, 80) : null,
    chain: clip(raw.chain, 80),
    keepStar: starLevel(raw.keepStar),
    chainSource: clip(raw.chainSource, 80),
    at: Number(raw.at) || Date.now(),
  };
}

async function handleRunGet(env, user) {
  await ensureRuns(env);
  const row = await env.DB.prepare("SELECT run_json, updated_at FROM runs WHERE user_id = ?")
    .bind(user.id)
    .first();
  if (!row) return json({ run: null, updatedAt: 0 });
  let run = null;
  try {
    run = JSON.parse(row.run_json);
  } catch {
    run = null;
  }
  return json({ run, updatedAt: Number(row.updated_at) || 0 });
}

async function handleRunPut(request, env, user) {
  await ensureRuns(env);
  const body = await request.json().catch(() => ({}));
  const run = sanitizeRun(body.run);
  if (!run) return json({ error: "EMPTY" }, 400);
  const prev = await env.DB.prepare("SELECT run_json, updated_at FROM runs WHERE user_id = ?")
    .bind(user.id)
    .first();
  let old = null;
  if (prev?.run_json) {
    try {
      old = JSON.parse(prev.run_json);
    } catch {
      old = null;
    }
  }
  if (old && runMatters(old) && !runMatters(run)) {
    return json({ ok: true, updatedAt: Number(prev.updated_at) || 0, kept: true });
  }
  if (!run.sourceUrl && old) {
    const oldUrl = clip(old.sourceUrl, 500);
    const sameText =
      oldUrl &&
      String(old.source || "").slice(0, 80) &&
      String(old.source || "").slice(0, 80) === String(run.source || "").slice(0, 80);
    if (sameText) run.sourceUrl = oldUrl;
  }
  const at = Date.now();
  run.at = at;
  await env.DB.prepare(
    `INSERT INTO runs (user_id, run_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       run_json = excluded.run_json,
       updated_at = excluded.updated_at`
  )
    .bind(user.id, JSON.stringify(run), at)
    .run();
  return json({ ok: true, updatedAt: at });
}

async function ensurePrefs(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS prefs (
      user_id TEXT PRIMARY KEY,
      prefs_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )`
  ).run();
}

function sanitizePrefs(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  return {
    videoLinks: Boolean(o.videoLinks),
    compass: Boolean(o.compass),
    fillAnswer: Boolean(o.fillAnswer),
  };
}

async function handlePrefsGet(env, user) {
  await ensurePrefs(env);
  const row = await env.DB.prepare("SELECT prefs_json FROM prefs WHERE user_id = ?")
    .bind(user.id)
    .first();
  if (!row) return json({ prefs: null });
  let prefs = sanitizePrefs({});
  try {
    prefs = sanitizePrefs(JSON.parse(row.prefs_json));
  } catch {
    /* default */
  }
  return json({ prefs });
}

async function handlePrefsPut(request, env, user) {
  await ensurePrefs(env);
  const body = await request.json().catch(() => ({}));
  const prefs = sanitizePrefs(body.prefs);
  const at = Date.now();
  await env.DB.prepare(
    `INSERT INTO prefs (user_id, prefs_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       prefs_json = excluded.prefs_json,
       updated_at = excluded.updated_at`
  )
    .bind(user.id, JSON.stringify(prefs), at)
    .run();
  return json({ ok: true, prefs });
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
  if (path === "/api/auth/apple/start" && method === "GET") return appleStartJson(request, env);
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

  if (path === "/api/run" && (method === "GET" || method === "PUT")) {
    if (!env.DB) return json({ error: "AUTH_NOT_READY" }, 501);
    const user = await userFromSession(env, request);
    if (!user) return json({ error: "AUTH_DENIED" }, 401);
    if (method === "GET") return handleRunGet(env, user);
    return handleRunPut(request, env, user);
  }

  if (path === "/api/prefs" && (method === "GET" || method === "PUT")) {
    if (!env.DB) return json({ error: "AUTH_NOT_READY" }, 501);
    const user = await userFromSession(env, request);
    if (!user) return json({ error: "AUTH_DENIED" }, 401);
    if (method === "GET") return handlePrefsGet(env, user);
    return handlePrefsPut(request, env, user);
  }

  return json({ error: "NOT_FOUND" }, 404);
}
