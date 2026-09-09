export const MAX_TERMS = 8;
export const MAX_PICKED = 5;

export function foldTerm(s: string) {
  return String(s || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/['’`]/g, "");
}

export function cleanTerm(raw: string) {
  return String(raw || "").replace(/\s+/g, " ").trim();
}

export function sameTerm(a: string, b: string) {
  return foldTerm(a).trim() === foldTerm(b).trim();
}

export function isYouTerm(s: string) {
  const t = foldTerm(s)
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9а-яіїєґё ]/gi, " ");
  return /(?:^|\s)(you|your|yours|yourself|youre|youll|youd|ты|тебе|тебя|тобой|твой|твоя|твое|твоё|твои|ти|тобі|твій|твоє|ваш|ваша|ваше|ваши|вам|вами)(?:\s|$)/.test(
    t
  );
}

export function termInText(term: string, text: string): boolean {
  const t = foldTerm(term).trim();
  const hay = foldTerm(text);
  if (!t) return true;
  if (hay.includes(t)) return true;
  const parts = t.split(/\s+/).filter(Boolean);
  if (parts.length > 1) return parts.every((p) => termInText(p, text));
  if (t.length > 5) {
    const stem = t.slice(0, -2);
    if (stem.length >= 4 && hay.includes(stem)) return true;
  }
  return false;
}

export function missingTerms(terms: string[], text: string) {
  return terms.filter((w) => !termInText(w, text));
}
