import { t, type Lang } from "./i18n";
import { getKey, getLang, getModel, getReasoning } from "./storage";

function fail(data: { error?: string; message?: string }, status: number, lang: Lang): never {
  if (status === 524) throw new Error(t(lang, "err.TIMEOUT"));
  const code = data.error || "";
  const fromModel = String(data.message || "").trim();
  if (code === "MODEL" && fromModel) throw new Error(fromModel.slice(0, 400));
  const mapped = t(lang, `err.${code}`);
  const msg =
    mapped !== `err.${code}` ? mapped : fromModel || t(lang, "err.generic") + ` (${status})`;
  throw new Error(msg);
}

async function parse(res: Response, lang: Lang = getLang()) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) fail(data, res.status, lang);
  return data;
}

export async function status() {
  const res = await fetch("/api/status");
  return parse(res);
}

export async function testKey(apiKey: string, model?: string, reasoning?: boolean) {
  const lang = getLang();
  const res = await fetch("/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      apiKey,
      model,
      reasoning: reasoning !== false,
      lang,
    }),
  });
  return parse(res, lang);
}

export type AuthUser = { id: string; email: string | null; provider: string };

export async function authMe() {
  const res = await fetch("/api/auth/me");
  return parse(res);
}

export async function logout() {
  const res = await fetch("/api/auth/logout", { method: "POST" });
  return parse(res);
}

declare global {
  interface Window {
    AppleID?: {
      auth: {
        init: (cfg: Record<string, string | boolean>) => void;
        signIn: () => Promise<{
          authorization?: { code?: string; id_token?: string; state?: string };
        }>;
      };
    };
  }
}

function loadAppleJs() {
  if (window.AppleID) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("apple js"));
    document.head.appendChild(s);
  });
}

export async function signInWithApple() {
  await loadAppleJs();
  const res = await fetch("/api/auth/apple/start");
  const cfg = await parse(res);
  if (!window.AppleID || !cfg.clientId) throw new Error("apple js");
  window.AppleID.auth.init({
    clientId: cfg.clientId,
    scope: "name email",
    redirectURI: cfg.redirectUri,
    state: cfg.state,
    usePopup: true,
  });
  const data = await window.AppleID.auth.signIn();
  const a = data.authorization || {};
  const f = document.createElement("form");
  f.method = "POST";
  f.action = "/api/auth/apple/callback";
  for (const [name, value] of [
    ["code", a.code],
    ["id_token", a.id_token],
    ["state", a.state || cfg.state],
  ] as const) {
    const i = document.createElement("input");
    i.type = "hidden";
    i.name = name;
    i.value = String(value || "");
    f.appendChild(i);
  }
  document.body.appendChild(f);
  f.submit();
}

export async function fetchBook() {
  const res = await fetch("/api/book");
  const data = await parse(res);
  return data.pages || [];
}

export async function fetchRun() {
  const res = await fetch("/api/run");
  const data = await parse(res);
  return { run: data.run || null, updatedAt: Number(data.updatedAt) || 0 };
}

export async function pushRun(run: import("./storage").RunSave) {
  const res = await fetch("/api/run", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ run }),
  });
  return parse(res);
}

export async function fetchPrefs() {
  const res = await fetch("/api/prefs");
  const data = await parse(res);
  if (data.prefs == null) {
    return { prefs: null as { videoLinks: boolean; compass: boolean; fillAnswer: boolean } | null };
  }
  return {
    prefs: {
      videoLinks: Boolean(data.prefs.videoLinks),
      compass: Boolean(data.prefs.compass),
      fillAnswer: Boolean(data.prefs.fillAnswer),
    },
  };
}

export async function pushPrefs(prefs: { videoLinks: boolean; compass: boolean; fillAnswer: boolean }) {
  const res = await fetch("/api/prefs", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prefs }),
  });
  return parse(res);
}

export async function pullTranscript(url: string) {
  const lang = getLang();
  const res = await fetch("/api/transcript", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, lang }),
  });
  const data = await parse(res, lang);
  return { text: String(data.text || ""), kind: String(data.kind || "") };
}

export async function pushBook(pages: import("./types").Page[]) {
  const lang = getLang();
  const res = await fetch("/api/book", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pages }),
  });
  const data = await parse(res, lang);
  return data.pages || [];
}

export async function step(name: string, payload: Record<string, unknown>) {
  const lang = getLang();
  const res = await fetch("/api/step", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      step: name,
      payload,
      apiKey: getKey(),
      model: getModel(),
      reasoning: getReasoning(),
      lang,
    }),
  });
  const data = await parse(res, lang);
  return data.data;
}
