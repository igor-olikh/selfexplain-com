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

function textWords(text: string) {
  return foldTerm(text)
    .split(/[^a-z0-9а-яіїєґ]+/i)
    .filter(Boolean);
}

function wordHitsTerm(term: string, word: string) {
  if (word === term) return true;
  const short = term.length <= word.length ? term : word;
  const long = term.length <= word.length ? word : term;
  if (short.length >= 3 && long.startsWith(short) && long.length - short.length <= 3) return true;
  if (term.length > 5 && word.length > 5 && Math.abs(term.length - word.length) <= 3) {
    const termStem = term.slice(0, -2);
    const wordStem = word.slice(0, -2);
    if (termStem.length >= 4 && word.startsWith(termStem) && term.startsWith(wordStem)) return true;
  }
  return false;
}

export function termInText(term: string, text: string): boolean {
  const t = foldTerm(term).trim();
  if (!t) return true;
  const parts = t.split(/\s+/).filter(Boolean);
  if (parts.length > 1) return parts.every((p) => termInText(p, text));
  return textWords(text).some((w) => wordHitsTerm(t, w));
}

export function missingTerms(terms: string[], text: string) {
  return terms.filter((w) => !termInText(w, text));
}

export function sentencesForTerms(source: string, terms: string[], cap = 6) {
  if (!terms.length) return [];
  const parts = String(source || "")
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length > 8);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const sent of parts) {
    if (!terms.some((w) => termInText(w, sent))) continue;
    const key = foldTerm(sent);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(sent);
    if (out.length >= cap) break;
  }
  return out;
}

export function sentencesForPicked(
  topicHay: string,
  source: string,
  terms: string[],
  cap = 6
) {
  const out = sentencesForTerms(topicHay, terms, cap);
  const uncovered = terms.filter((w) => !out.some((s) => termInText(w, s)));
  for (const w of uncovered) {
    const [sent] = sentencesForTerms(source, [w], 1);
    if (!sent) continue;
    if (out.some((s) => foldTerm(s) === foldTerm(sent))) continue;
    if (out.length >= cap) out.pop();
    out.push(sent);
  }
  return out;
}
