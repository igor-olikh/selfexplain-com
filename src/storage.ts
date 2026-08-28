import type { Lang } from "./i18n";
import type { Page } from "./types";

const KEY = "feynman.key";
const MODEL = "feynman.model";
const REASON = "feynman.reasoning";
const BOOK = "feynman.book";
const LANG = "feynman.lang";

export function getKey(): string {
  return localStorage.getItem(KEY) || "";
}
export function setKey(v: string) {
  localStorage.setItem(KEY, v.trim());
}
export function getModel(): string {
  return localStorage.getItem(MODEL) || "openai/gpt-4o-mini";
}
export function setModel(v: string) {
  localStorage.setItem(MODEL, v);
}
export function getReasoning(): boolean {
  const v = localStorage.getItem(REASON);
  if (v === "0" || v === "false") return false;
  return true;
}
export function setReasoning(v: boolean) {
  localStorage.setItem(REASON, v ? "1" : "0");
}
export function getBook(): Page[] {
  try {
    const raw = localStorage.getItem(BOOK);
    return raw ? (JSON.parse(raw) as Page[]) : [];
  } catch {
    return [];
  }
}
export function addPage(p: Page) {
  const book = [p, ...getBook()].slice(0, 40);
  localStorage.setItem(BOOK, JSON.stringify(book));
}
export function setBook(pages: Page[]) {
  localStorage.setItem(BOOK, JSON.stringify(pages.slice(0, 40)));
}
export function getLang(): Lang {
  const v = localStorage.getItem(LANG);
  if (v === "uk" || v === "ru" || v === "en") return v;
  return "en";
}
export function setLang(v: Lang) {
  localStorage.setItem(LANG, v);
}
