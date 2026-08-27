import { t, type Lang } from "./i18n";
import { getKey, getLang, getModel } from "./storage";

function fail(data: { error?: string; message?: string }, status: number, lang: Lang): never {
  const code = data.error || "";
  const mapped = t(lang, `err.${code}`);
  const msg =
    mapped !== `err.${code}` ? mapped : data.message || t(lang, "err.generic") + ` (${status})`;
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

export async function testKey(apiKey: string, model?: string) {
  const lang = getLang();
  const res = await fetch("/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey, model, lang }),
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

export async function fetchBook() {
  const res = await fetch("/api/book");
  const data = await parse(res);
  return data.pages || [];
}

export async function pushBook(pages: { id: string; at: number; concept: string; final: string; score: number }[]) {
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
      lang,
    }),
  });
  const data = await parse(res, lang);
  return data.data;
}
