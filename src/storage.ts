import type { Lang } from "./i18n";
import { starLevel } from "./star";
import type { CompassQ } from "./compass";
import type {
  Concept,
  Grade,
  Hole,
  Page,
  Passage,
  QA,
  Question,
} from "./types";

const KEY = "feynman.key";
const MODEL = "feynman.model";
const REASON = "feynman.reasoning";
const BOOK = "feynman.book";
const LANG = "feynman.lang";
const RUN = "feynman.run";
const VIDEO = "feynman.videoLinks";
const COMPASS = "feynman.compass";
const FILL = "feynman.fillAnswer";

export type RunSave = {
  screen: "home" | "run" | "book" | "read";
  source: string;
  stepI: number;
  tooBroad: boolean;
  warning: string | null;
  concepts: Concept[];
  terms: string[];
  picked: string[];
  topicPassages: string[];
  concept: Concept | null;
  explanation: string;
  qa: QA[];
  pendingQ: string;
  answer: string;
  holes: Hole[];
  gapSummary: string;
  solid: boolean;
  passages: Passage[];
  materialNotes: string;
  analogy: string;
  analogyFb: {
    maps: string[];
    breaks: string[];
    question: string;
    usable: boolean;
  } | null;
  altAnalogy?: string;
  finalText: string;
  questions: Question[];
  answers: string[];
  grade: Grade | null;
  readingId: string | null;
  sourceUrl?: string;
  compassQs?: CompassQ[];
  chain?: string;
  keepStar?: boolean | 0 | 1 | 2;
  chainSource?: string;
  at?: number;
};

export function getKey(): string {
  return localStorage.getItem(KEY) || "";
}
export function setKey(v: string) {
  localStorage.setItem(KEY, v.trim());
}
export function getModel(): string {
  const v = localStorage.getItem(MODEL);
  if (
    !v ||
    v === "openai/gpt-4o-mini" ||
    v === "arcee-ai/trinity-large-thinking:free"
  ) {
    return "deepseek/deepseek-v4.1-flash";
  }
  return v;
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
export function getVideoLinks(): boolean {
  return localStorage.getItem(VIDEO) === "1";
}
export function setVideoLinks(v: boolean) {
  localStorage.setItem(VIDEO, v ? "1" : "0");
}
export function getCompass(): boolean {
  return localStorage.getItem(COMPASS) === "1";
}
export function setCompass(v: boolean) {
  localStorage.setItem(COMPASS, v ? "1" : "0");
}
export function getFillAnswer(): boolean {
  return localStorage.getItem(FILL) === "1";
}
export function setFillAnswer(v: boolean) {
  localStorage.setItem(FILL, v ? "1" : "0");
}
function normalizePageChat(p: Page): Page {
  const raw = p.chat as unknown;
  const extraPending = String(p.pendingQ || "");
  const chatSeed = String(p.chatSeed || "");
  if (!Array.isArray(raw) || raw.length === 0) {
    return { ...p, chat: [], pendingQ: extraPending, chatSeed };
  }
  const first = raw[0] as { q?: unknown; a?: unknown; from?: unknown; text?: unknown };
  if (typeof first.q === "string" || typeof first.a === "string") {
    return {
      ...p,
      chat: raw
        .map((t) => {
          const row = t as { q?: unknown; a?: unknown };
          return { q: String(row.q || ""), a: String(row.a || "") };
        })
        .filter((t) => t.q && t.a),
      pendingQ: extraPending,
      chatSeed,
    };
  }
  const chat: QA[] = [];
  let pending = extraPending;
  let lastKid = "";
  let seed = chatSeed;
  for (const t of raw as { from?: string; text?: string }[]) {
    if (t.from === "kid") {
      lastKid = String(t.text || "");
    } else if (t.from === "you") {
      if (lastKid) {
        chat.push({ q: lastKid, a: String(t.text || "") });
        lastKid = "";
        pending = extraPending;
      } else if (!seed) {
        seed = String(t.text || "");
      }
    }
  }
  if (lastKid) pending = lastKid;
  return { ...p, chat, pendingQ: pending, chatSeed: seed, starred: starLevel(p.starred) };
}

export function getBook(): Page[] {
  try {
    const raw = localStorage.getItem(BOOK);
    const list = raw ? (JSON.parse(raw) as Page[]) : [];
    return list.map((p) => ({ ...normalizePageChat(p), starred: starLevel(p.starred) }));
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

function asScreen(v: unknown): RunSave["screen"] {
  if (v === "home" || v === "run" || v === "book" || v === "read") return v;
  return "home";
}

export function runIsOpen(r: RunSave | null | undefined): boolean {
  if (!r || r.grade) return false;
  if (r.concept) return true;
  if (r.concepts && r.concepts.length) return true;
  if (r.stepI > 0) return true;
  if (String(r.explanation || "").trim()) return true;
  if (r.qa && r.qa.length) return true;
  if (String(r.pendingQ || "").trim()) return true;
  if (r.holes && r.holes.length) return true;
  if (r.compassQs && r.compassQs.length) return true;
  if (String(r.materialNotes || "").trim()) return true;
  if (String(r.analogy || "").trim()) return true;
  if (String(r.finalText || "").trim()) return true;
  return false;
}

/**
 * Notebook uses /book. Saved runs only restore study screens (home | run),
 * never book/read — those hid the paste box when / was opened again.
 * After a grade, keep "run" so the Nail result still reloads.
 */
export function studyScreen(
  r: RunSave | null | undefined,
  ui?: "home" | "run" | "book" | "read"
): "home" | "run" {
  if (runIsOpen(r)) return "run";
  if (ui === "run") return "run";
  if (r?.screen === "run" && r.grade) return "run";
  return "home";
}

export function runMatters(r: RunSave | null | undefined): boolean {
  if (!r) return false;
  if (r.grade) return true;
  if (runIsOpen(r)) return true;
  if (String(r.source || "").trim()) return true;
  if (String(r.answer || "").trim()) return true;
  return false;
}

function runFingerprint(r: RunSave): string {
  return JSON.stringify([
    r.source,
    r.sourceUrl || "",
    r.stepI,
    Boolean(r.tooBroad),
    r.warning,
    r.concepts,
    r.terms,
    r.picked,
    r.topicPassages,
    r.concept,
    r.explanation,
    r.qa,
    r.pendingQ,
    r.answer,
    r.holes,
    r.gapSummary,
    Boolean(r.solid),
    r.passages,
    r.materialNotes,
    r.analogy,
    r.analogyFb,
    r.altAnalogy || "",
    r.finalText,
    r.questions,
    r.answers,
    r.grade,
    r.readingId,
    r.compassQs || [],
    r.chain || "",
    starLevel(r.keepStar),
    r.chainSource || "",
  ]);
}

export function sameRun(a: RunSave, b: RunSave): boolean {
  return runFingerprint(a) === runFingerprint(b);
}

export function takeRemoteRun(
  local: RunSave | null | undefined,
  remote: RunSave | null | undefined,
  remoteAt = 0,
): boolean {
  if (!remote || !runMatters(remote)) return false;
  if (!local || !runMatters(local)) return true;
  const localAt = local.at || 0;
  const remoteStamp = remoteAt || remote.at || 0;
  return remoteStamp >= localAt;
}

export function parseRun(raw: unknown): RunSave | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const answers = Array.isArray(o.answers) ? o.answers.map(String) : [];
  while (answers.length < 3) answers.push("");
  return {
    screen: asScreen(o.screen),
    source: String(o.source || ""),
    sourceUrl: String(o.sourceUrl || ""),
    stepI: Math.min(6, Math.max(0, Number(o.stepI) || 0)),
    tooBroad: Boolean(o.tooBroad),
    warning: o.warning == null ? null : String(o.warning),
    concepts: Array.isArray(o.concepts) ? o.concepts : [],
    terms: Array.isArray(o.terms) ? o.terms.map(String).filter(Boolean) : [],
    picked: Array.isArray(o.picked) ? o.picked.map(String).filter(Boolean) : [],
    topicPassages: Array.isArray(o.topicPassages)
      ? o.topicPassages.map(String).filter(Boolean)
      : [],
    concept: (o.concept as RunSave["concept"]) || null,
    explanation: String(o.explanation || ""),
    qa: Array.isArray(o.qa) ? (o.qa as RunSave["qa"]) : [],
    pendingQ: String(o.pendingQ || ""),
    answer: String(o.answer || ""),
    holes: Array.isArray(o.holes) ? (o.holes as RunSave["holes"]) : [],
    gapSummary: String(o.gapSummary || ""),
    solid: Boolean(o.solid),
    passages: Array.isArray(o.passages) ? (o.passages as RunSave["passages"]) : [],
    materialNotes: String(o.materialNotes || ""),
    analogy: String(o.analogy || ""),
    analogyFb: (o.analogyFb as RunSave["analogyFb"]) || null,
    altAnalogy: String(o.altAnalogy || ""),
    finalText: String(o.finalText || ""),
    questions: Array.isArray(o.questions) ? (o.questions as RunSave["questions"]) : [],
    answers: answers.slice(0, 3),
    grade: (o.grade as RunSave["grade"]) || null,
    readingId: o.readingId ? String(o.readingId) : null,
    compassQs: Array.isArray(o.compassQs)
      ? (o.compassQs as RunSave["compassQs"])
      : [],
    chain: String(o.chain || "").slice(0, 80),
    keepStar: starLevel(o.keepStar),
    chainSource: String(o.chainSource || "").slice(0, 80),
    at: Number(o.at) || 0,
  };
}

export function getRun(): RunSave | null {
  try {
    const raw = localStorage.getItem(RUN);
    if (!raw) return null;
    return parseRun(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function setRun(v: RunSave) {
  try {
    localStorage.setItem(RUN, JSON.stringify({ ...v, at: v.at || Date.now() }));
  } catch {
    /* quota */
  }
}
