import { useEffect, useMemo, useRef, useState } from "react";
import { DEMO } from "./demo";
import { nextStar, starLevel } from "./star";
import {
  authMe,
  fetchBook,
  fetchPrefs,
  fetchRun,
  logout,
  pullTranscript,
  pushBook,
  pushPrefs,
  pushRun,
  step,
  status as apiStatus,
  testKey,
  type AuthUser,
} from "./api";
import {
  LANGS,
  LANG_LOCALE,
  t,
  type Lang,
} from "./i18n";
import {
  addPage,
  getBook,
  getKey,
  getLang,
  getModel,
  getReasoning,
  getRun,
  getCompass,
  getFillAnswer,
  getVideoLinks,
  parseRun,
  runMatters,
  sameRun,
  studyScreen,
  takeRemoteRun,
  type RunSave,
  setBook as cacheBook,
  setKey,
  setLang as saveLang,
  setModel,
  setReasoning,
  setRun,
  setCompass as saveCompass,
  setFillAnswer as saveFillAnswer,
  setVideoLinks as saveVideoLinks,
} from "./storage";
import { isVideoUrl } from "./media";
import { downloadNotebook } from "./exportBook";
import { learnPicture, type TopicLine } from "./picture";
import { pptxToText } from "./pptx";
import {
  COMPASS_CAP,
  allCompassAnswered,
  liveCompass,
  questionsFromHoles,
  type CompassQ,
} from "./compass";
import {
  MAX_PICKED,
  cleanTerm,
  isYouTerm,
  missingTerms,
  sameTerm,
  sentencesForPicked,
  termInText,
} from "./terms";
import {
  MODELS,
  STEPS,
  type Concept,
  type Grade,
  type Hole,
  type Page,
  type Passage,
  type QA,
  type Question,
} from "./types";

type Screen = "home" | "run" | "book" | "read";

function countWords(s: string) {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

function siblingsOf(all: Concept[], picked: Concept | null) {
  if (!picked) return [];
  return all
    .filter((c) => c.id !== picked.id)
    .map((c) => ({ name: c.name, hook: c.hook }));
}

function kindLabel(lang: Lang, kind: string) {
  const key = `kind.${kind}`;
  const label = t(lang, key);
  return label === key ? kind : label;
}

function shortNudge(raw: string) {
  let t = raw.replace(/\s+/g, " ").trim();
  t = t.replace(/^(hint|nudge|подсказка|підказка)\s*[:.—-]\s*/i, "");
  t = (t.split(/(?<=[.!?])\s+/)[0] || t).trim();
  const words = t.split(" ").filter(Boolean);
  if (words.length > 12) t = words.slice(0, 12).join(" ");
  if (t.length > 80) {
    const slice = t.slice(0, 80);
    const sp = slice.lastIndexOf(" ");
    t = sp > 24 ? slice.slice(0, sp) : slice;
  }
  return t.replace(/[,:;.—-]+$/, "").trim();
}

function HintDot({
  label,
  onClick,
  disabled,
  quiet,
  on,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  quiet?: boolean;
  on?: boolean;
}) {
  return (
    <button
      type="button"
      className={`hint-dot${quiet ? " quiet" : ""}${on ? " on" : ""}`}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={quiet ? Boolean(on) : undefined}
      title={label}
    >
      {quiet ? (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
            d="M9 18h6M10 21h4M12 3a5 5 0 0 0-3 9c.6.6 1 1.4 1 2h4c0-.6.4-1.4 1-2a5 5 0 0 0-3-9z"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path fill="currentColor" d="M11 10h2v7h-2zm0-3.5h2V8h-2z" />
        </svg>
      )}
    </button>
  );
}

function placeTip(el: HTMLElement | null) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  el.classList.toggle("tip-end", r.left + r.width / 2 > window.innerWidth / 2);
}

function SourceHint({ text, label }: { text?: string; label: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  if (!text?.trim()) return null;
  return (
    <span
      className="src-hint"
      ref={ref}
      onPointerEnter={() => placeTip(ref.current)}
      onFocusCapture={() => placeTip(ref.current)}
    >
      <button type="button" className="src-hint-btn" aria-label={label}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path
            fill="currentColor"
            d="M11 10h2v7h-2zm0-3.5h2V8h-2z"
          />
        </svg>
      </button>
      <span className="src-hint-tip" role="tooltip">
        {text.trim()}
      </span>
    </span>
  );
}

function ThinkHint({ label, tip }: { label: string; tip: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span
      className="src-hint"
      ref={ref}
      onPointerEnter={() => placeTip(ref.current)}
      onFocusCapture={() => placeTip(ref.current)}
    >
      <button type="button" className="src-hint-btn" aria-label={label}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            d="M8 15c-2.2-1.2-3.5-3.4-3.5-5.7C4.5 6 7.4 3.5 11 3.5s6.5 2.5 6.5 5.8c0 2.4-1.4 4.6-3.7 5.7v1.5H11.2V15"
          />
          <circle cx="8.2" cy="20" r="1.1" fill="currentColor" />
          <circle cx="11" cy="18.2" r="0.8" fill="currentColor" />
        </svg>
      </button>
      <span className="src-hint-tip" role="tooltip">
        {tip}
      </span>
    </span>
  );
}

function WaitNote({ text }: { text?: string }) {
  return <SourceHint text={text} label={text || ""} />;
}

function TermStrip({
  terms,
  text,
  label,
  missing,
}: {
  terms: string[];
  text: string;
  label: string;
  missing?: string;
}) {
  if (!terms.length) return null;
  const tip = [label, missing].filter((x) => x?.trim()).join("\n\n");
  return (
    <div className="term-strip">
      <div className="term-chips">
        {terms.map((w) => (
          <span key={w} className={termInText(w, text) ? "term used" : "term miss"}>
            {w}
          </span>
        ))}
        <SourceHint text={tip} label={label} />
      </div>
    </div>
  );
}

function NoteList({
  title,
  items,
  empty,
  titleClass,
  onItem,
}: {
  title: string;
  items?: string[];
  empty: string;
  titleClass: string;
  onItem?: (x: string) => void;
}) {
  const list = (items || []).map((x) => String(x).trim()).filter(Boolean);
  return (
    <>
      <p className={titleClass}>{title}</p>
      {list.length ? (
        <ul className={onItem ? "talk-list" : undefined}>
          {list.map((x, i) => (
            <li key={i}>
              {onItem ? (
                <button type="button" className="talk-item" onClick={() => onItem(x)}>
                  {x}
                </button>
              ) : (
                x
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">{empty}</p>
      )}
    </>
  );
}

function quizLabel(lang: Lang, kind: string) {
  const key = `quiz.${kind}`;
  const label = t(lang, key);
  return label === key ? kind : label;
}

function cleanEvidence(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const s = String(item || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 400);
    if (!s) continue;
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= 3) break;
  }
  return out;
}

function evidenceText(items?: string[]) {
  return (items || []).map((x) => String(x).trim()).filter(Boolean).join("\n");
}

function evidenceFromText(text: string) {
  return cleanEvidence(
    text
      .split(/\n+/)
      .map((line) => line.replace(/^[-*•]\s*/, "").trim())
      .filter(Boolean)
  );
}

function hasMasteryBars(page: { masteryEvidence?: string[]; checkQuestion?: string }) {
  return Boolean(
    (page.masteryEvidence || []).some((x) => String(x).trim()) ||
      String(page.checkQuestion || "").trim()
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DUE_DAYS = 21;

function daysSince(at: number, now = Date.now()) {
  return Math.floor((now - at) / DAY_MS);
}

function dueAgain(starred: unknown, at: number, now = Date.now()) {
  return starLevel(starred) > 0 && daysSince(at, now) >= DUE_DAYS;
}

function starClass(v: unknown) {
  const n = starLevel(v);
  if (n === 2) return "star more";
  if (n === 1) return "star on";
  return "star";
}

function starTip(lang: Lang, v: unknown) {
  const n = starLevel(v);
  if (n === 2) return t(lang, "book.unstar");
  if (n === 1) return t(lang, "book.starMore");
  return t(lang, "book.star");
}

function dueLabel(lang: Lang, at: number, now = Date.now()) {
  const n = daysSince(at, now);
  const mod10 = n % 10;
  const mod100 = n % 100;
  const one = mod10 === 1 && mod100 !== 11;
  const few = mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14);
  const key =
    lang === "en" ? (n === 1 ? "book.due1" : "book.due") : one ? "book.due1" : few ? "book.due2" : "book.due";
  return t(lang, key, { n });
}

function countLabel(lang: Lang, n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  const one = mod10 === 1 && mod100 !== 11;
  const few = mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14);
  const key =
    lang === "en" ? (n === 1 ? "book.times1" : "book.times") : one ? "book.times1" : few ? "book.times2" : "book.times";
  return t(lang, key, { n });
}

function chainKey(p: Page) {
  return p.chain || p.id;
}

function asHref(raw: string) {
  const s = raw.trim();
  if (!s) return "";
  return /^https?:\/\//i.test(s) ? s : "https://" + s;
}

function videoUrlIn(text: string) {
  const first = (text || "").trim().split(/\s+/)[0]?.replace(/[),.;]+$/, "") || "";
  return first && isVideoUrl(first) ? first : "";
}

function originUrl(pages: Page[]) {
  for (const p of pages) {
    const saved = (p.sourceUrl || "").trim();
    if (saved) return saved;
  }
  for (const p of pages) {
    const found = videoUrlIn(p.source || "");
    if (found) return found;
  }
  return "";
}

function sameHead(text: string, head: string) {
  const h = head.trim();
  return h.length > 0 && text.trim().startsWith(h);
}

function urlsMatch(a: string, b: string) {
  const left = asHref(a);
  const right = asHref(b);
  return Boolean(left && right && left === right);
}

function againSeed(pages: Page[]) {
  return originUrl(pages) || (pages[0]?.source || "").trim();
}

function pageIsLatest(pages: Page[], page: Page) {
  const k = chainKey(page);
  return !pages.some((p) => chainKey(p) === k && p.at > page.at);
}

function chainCount(pages: Page[], page: Page) {
  const k = chainKey(page);
  return pages.reduce((n, p) => n + (chainKey(p) === k ? 1 : 0), 0);
}

function chainMates(pages: Page[], page: Page) {
  const k = chainKey(page);
  return pages.filter((p) => p.id !== page.id && chainKey(p) === k).sort((a, b) => b.at - a.at);
}

function groupChains(pages: Page[]) {
  const map = new Map<string, Page[]>();
  for (const p of pages) {
    const k = chainKey(p);
    const list = map.get(k);
    if (list) list.push(p);
    else map.set(k, [p]);
  }
  const groups = [...map.values()].map((list) => {
    const sorted = [...list].sort((a, b) => b.at - a.at);
    return { latest: sorted[0], rest: sorted.slice(1), n: sorted.length };
  });
  groups.sort(
    (a, b) =>
      starLevel(b.latest.starred) - starLevel(a.latest.starred) ||
      b.latest.at - a.latest.at
  );
  return groups;
}

function BeforePage({
  lang,
  onBack,
  onKey,
}: {
  lang: Lang;
  onBack: () => void;
  onKey: () => void;
}) {
  const steps = ["before.s1", "before.s2", "before.s3", "before.s4"] as const;
  return (
    <div className="picture before-page">
      <button type="button" className="ghost picture-back" onClick={onBack}>
        {t(lang, "before.back")}
      </button>
      <h1 className="station">{t(lang, "before.title")}</h1>
      <p className="hint">{t(lang, "before.lead")}</p>
      <ol className="before-steps">
        {steps.map((key) => (
          <li key={key}>{t(lang, key)}</li>
        ))}
      </ol>
      <div className="before-actions">
        <a
          className="primary"
          href="https://openrouter.ai/keys"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t(lang, "before.open")}
        </a>
        <button type="button" className="secondary" onClick={onKey}>
          {t(lang, "before.paste")}
        </button>
      </div>
    </div>
  );
}

function PicturePage({
  lang,
  pages,
  onBack,
  onOpen,
}: {
  lang: Lang;
  pages: Page[];
  onBack: () => void;
  onOpen: (id: string) => void;
}) {
  const pic = learnPicture(pages);
  const parts = [
    { key: "solid" as const, items: pic.solid },
    { key: "mid" as const, items: pic.mid },
    { key: "thin" as const, items: pic.thin },
  ];
  return (
    <div className="picture">
      <button type="button" className="ghost picture-back" onClick={onBack}>
        {t(lang, "book.pictureBack")}
      </button>
      <h1 className="station">{t(lang, "book.picture")}</h1>
      <p className="hint">
        {t(lang, "book.pictureLead", { topics: pic.topics, rounds: pic.rounds })}
      </p>
      {pic.topics > 0 && (
        <div
          className="picture-bar"
          role="img"
          aria-label={t(lang, "book.pictureLead", { topics: pic.topics, rounds: pic.rounds })}
        >
          {parts.map((part) =>
            part.items.length ? (
              <i
                key={part.key}
                className={part.key}
                style={{ width: `${(part.items.length / pic.topics) * 100}%` }}
              />
            ) : null
          )}
        </div>
      )}
      <ul className="picture-key">
        {parts.map((part) => (
          <li key={part.key}>
            <i className={part.key} />
            {t(lang, `book.${part.key}`)} · {part.items.length}
          </li>
        ))}
      </ul>
      {parts.map((part) => (
        <section key={part.key}>
          <h2 className={part.key}>{t(lang, `book.${part.key}`)}</h2>
          {part.items.length === 0 ? (
            <p className="picture-none">{t(lang, "book.none")}</p>
          ) : (
            part.items.map((row) => (
              <TopicRow key={row.id} lang={lang} row={row} onOpen={onOpen} />
            ))
          )}
        </section>
      ))}
      <section>
        <h2 className="rose">{t(lang, "book.rose")}</h2>
        {pic.rose.length === 0 ? (
          <p className="picture-none">{t(lang, "book.roseNone")}</p>
        ) : (
          pic.rose.map((row) => (
            <button
              key={row.id}
              type="button"
              className="picture-row"
              onClick={() => onOpen(row.id)}
            >
              <span>{row.name}</span>
              <b>
                {row.first} → {row.score}
              </b>
            </button>
          ))
        )}
      </section>
    </div>
  );
}

function TopicRow({
  lang,
  row,
  onOpen,
}: {
  lang: Lang;
  row: TopicLine;
  onOpen: (id: string) => void;
}) {
  return (
    <button type="button" className="picture-row" onClick={() => onOpen(row.id)}>
      <span>{row.name}</span>
      <b>
        {t(lang, "book.score", { score: row.score })}
        {row.rounds > 1 ? ` · ${countLabel(lang, row.rounds)}` : ""}
      </b>
    </button>
  );
}

export function App() {
  const [boot] = useState(getRun);
  const [lang, setLangState] = useState<Lang>(getLang);
  const [screen, setScreen] = useState<Screen>(() => {
    // /book is the notebook URL. Never restore screen "book"/"read" on /.
    // Those were saved into the run and hid the paste box for returning visitors.
    if (window.location.pathname === "/book") return "book";
    return studyScreen(boot);
  });
  const [source, setSource] = useState(boot?.source || "");
  const [instruction, setInstruction] = useState("");
  const [sourceUrl, setSourceUrl] = useState(boot?.sourceUrl || "");
  const linkRef = useRef(boot?.sourceUrl || "");
  const [repeatChain, setRepeatChain] = useState(boot?.chain || "");
  const [repeatStar, setRepeatStar] = useState(starLevel(boot?.keepStar));
  const [repeatHead, setRepeatHead] = useState(boot?.chainSource || "");
  const [repeatCheck, setRepeatCheck] = useState("");
  const [evidenceDraft, setEvidenceDraft] = useState("");
  const [checkDraft, setCheckDraft] = useState("");
  const [stepI, setStepI] = useState(boot?.stepI || 0);
  const [viewI, setViewI] = useState(boot?.stepI || 0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [path, setPath] = useState(() => window.location.pathname);
  const [envKey, setEnvKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState(getKey());
  const [modelDraft, setModelDraft] = useState(getModel);
  const [reasoningDraft, setReasoningDraft] = useState(getReasoning);
  const [videoLinks, setVideoLinksState] = useState(getVideoLinks);
  const [compass, setCompassState] = useState(getCompass);
  const [fillAnswer, setFillAnswerState] = useState(getFillAnswer);
  const [keyOk, setKeyOk] = useState("");

  const [tooBroad, setTooBroad] = useState(Boolean(boot?.tooBroad));
  const [warning, setWarning] = useState<string | null>(boot?.warning ?? null);
  const [concepts, setConcepts] = useState<Concept[]>(boot?.concepts || []);
  const [terms, setTerms] = useState<string[]>(boot?.terms || []);
  const [picked, setPicked] = useState<string[]>(boot?.picked || []);
  const [topicPassages, setTopicPassages] = useState<string[]>(boot?.topicPassages || []);
  const [termDraft, setTermDraft] = useState("");
  const [concept, setConcept] = useState<Concept | null>(boot?.concept || null);
  const [explanation, setExplanation] = useState(boot?.explanation || "");
  const [qa, setQa] = useState<QA[]>(boot?.qa || []);
  const [pendingQ, setPendingQ] = useState(boot?.pendingQ || "");
  const [youngWait, setYoungWait] = useState(false);
  const [youngNudge, setYoungNudge] = useState("");
  const [answer, setAnswer] = useState(boot?.answer || "");
  const [holes, setHoles] = useState<Hole[]>(boot?.holes || []);
  const [compassQs, setCompassQs] = useState<CompassQ[]>(boot?.compassQs || []);
  const [gapSummary, setGapSummary] = useState(boot?.gapSummary || "");
  const [solid, setSolid] = useState(Boolean(boot?.solid));
  const [passages, setPassages] = useState<Passage[]>(boot?.passages || []);
  const [materialNotes, setMaterialNotes] = useState(boot?.materialNotes || "");
  const [analogy, setAnalogy] = useState(boot?.analogy || "");
  const [analogyFb, setAnalogyFb] = useState<{
    maps: string[];
    breaks: string[];
    question: string;
    usable: boolean;
  } | null>(boot?.analogyFb || null);
  const [altAnalogy, setAltAnalogy] = useState(boot?.altAnalogy || "");
  const [finalText, setFinalText] = useState(boot?.finalText || "");
  const [questions, setQuestions] = useState<Question[]>(boot?.questions || []);
  const [answers, setAnswers] = useState<string[]>(boot?.answers || ["", "", ""]);
  const [grade, setGrade] = useState<Grade | null>(boot?.grade || null);
  const [book, setBook] = useState<Page[]>(getBook());
  const [reading, setReading] = useState<Page | null>(() => {
    if (!boot?.readingId) return null;
    return getBook().find((p) => p.id === boot.readingId) || null;
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [providers, setProviders] = useState<{ google: boolean; apple: boolean }>({
    google: false,
    apple: false,
  });
  const youngChatRef = useRef<HTMLDivElement>(null);
  const youngLastRef = useRef<HTMLDivElement>(null);
  const youngAnswerRef = useRef<HTMLTextAreaElement>(null);
  const quizAnswerRefs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const reviewChatRef = useRef<HTMLDivElement>(null);
  const reviewLastRef = useRef<HTMLDivElement>(null);
  const [reviewDraft, setReviewDraft] = useState("");
  const skipCloud = useRef(true);

  const readingId = reading?.id || "";
  useEffect(() => {
    if (!readingId) {
      setEvidenceDraft("");
      setCheckDraft("");
      return;
    }
    const page = getBook().find((p) => p.id === readingId);
    setEvidenceDraft(evidenceText(page?.masteryEvidence));
    setCheckDraft(String(page?.checkQuestion || ""));
  }, [readingId]);

  const current = STEPS[viewI] || STEPS[stepI];
  const lookBack = screen === "run" && viewI < stepI;
  const youngLiveQ = String(pendingQ || "").trim();
  const youngLastQ = qa.length ? String(qa[qa.length - 1]?.q || "").trim() : "";
  const youngHasNewQ = Boolean(youngLiveQ && youngLiveQ !== youngLastQ);
  const compassLive = liveCompass(compassQs);
  const compassOn = compass && compassLive.length >= 1;
  const needsKey = !getKey() && !envKey;
  const stepTitle = t(lang, `steps.${current.key}.title`);
  const stepHint = t(lang, `steps.${current.key}.hint`);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      path === "/key"
        ? t(lang, "settings.title")
        : path === "/before"
          ? t(lang, "before.title")
          : path === "/summary"
            ? t(lang, "book.picture")
            : path === "/book"
              ? t(lang, "book.title")
              : t(lang, "meta.title");
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", t(lang, "meta.description"));
  }, [lang, path]);

  useEffect(() => {
    const packed: RunSave = {
      screen: "home",
      source,
      sourceUrl,
      stepI,
      tooBroad,
      warning,
      concepts,
      terms,
      picked,
      topicPassages,
      concept,
      explanation,
      qa,
      pendingQ,
      answer,
      holes,
      gapSummary,
      solid,
      passages,
      materialNotes,
      analogy,
      analogyFb,
      altAnalogy,
      finalText,
      questions,
      answers,
      grade,
      readingId: reading?.id || null,
      compassQs,
      chain: repeatChain,
      keepStar: repeatStar,
      chainSource: repeatHead,
      at: 0,
    };
    // Persist only study screens. Notebook navigation lives at /book, not in the run.
    packed.screen = studyScreen(packed, screen);
    const prev = getRun();
    if (prev && runMatters(prev) && !runMatters(packed)) return;
    const same = Boolean(prev && sameRun(prev, packed));
    const healNav =
      Boolean(prev) && (prev!.screen === "book" || prev!.screen === "read");
    packed.at = same && !healNav ? prev?.at || Date.now() : Date.now();
    if (!same || healNav) setRun(packed);
    if (!user || skipCloud.current || !runMatters(packed) || (same && !healNav)) return;
    const id = setTimeout(() => {
      pushRun(packed).catch(() => {});
    }, 1500);
    return () => clearTimeout(id);
  }, [
    screen,
    source,
    stepI,
    tooBroad,
    warning,
    concepts,
    terms,
    picked,
    topicPassages,
    concept,
    explanation,
    qa,
    pendingQ,
    answer,
    holes,
    gapSummary,
    solid,
    passages,
    materialNotes,
    analogy,
    analogyFb,
    altAnalogy,
    finalText,
    questions,
    answers,
    grade,
    reading,
    user,
    sourceUrl,
    compassQs,
    repeatChain,
    repeatStar,
    repeatHead,
  ]);

  useEffect(() => {
    if (screen !== "read") return;
    const id = requestAnimationFrame(() => {
      const chat = reviewChatRef.current;
      if (chat) chat.scrollTo({ top: chat.scrollHeight, behavior: "smooth" });
      reviewLastRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    return () => cancelAnimationFrame(id);
  }, [reading?.chat, reading?.pendingQ, reading?.chatSeed, busy, screen]);

  useEffect(() => {
    if (screen !== "run" || current.key !== "young") return;
    const id = requestAnimationFrame(() => {
      const chat = youngChatRef.current;
      if (chat) chat.scrollTo({ top: chat.scrollHeight, behavior: "smooth" });
      youngLastRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    return () => cancelAnimationFrame(id);
  }, [qa, pendingQ, busy, screen, current.key]);

  useEffect(() => {
    apiStatus()
      .then((s) => setEnvKey(Boolean(s.envKey)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const langQ = q.get("lang");
    if (langQ === "en" || langQ === "uk" || langQ === "ru") {
      saveLang(langQ);
      setLangState(langQ);
    }
    const login = q.get("login");
    if (login === "ok") setKeyOk(t(getLang(), "auth.ok"));
    if (login === "denied") setErr(t(getLang(), "auth.denied"));
    if (login) {
      const u = new URL(window.location.href);
      u.searchParams.delete("login");
      window.history.replaceState({}, "", u.pathname + u.search);
    }
    (async () => {
      try {
        const me = await authMe();
        setProviders(me.providers || { google: false, apple: false });
        const u = me.user || null;
        setUser(u);
        if (!u) {
          skipCloud.current = true;
          return;
        }
        const local = getBook();
        if (local.length) {
          const merged = await pushBook(local);
          setBook(merged);
          cacheBook(merged);
        } else {
          const remote = await fetchBook();
          setBook(remote);
          cacheBook(remote);
        }
        try {
          const remotePrefs = await fetchPrefs();
          if (remotePrefs.prefs) {
            setVideoLinksState(remotePrefs.prefs.videoLinks);
            saveVideoLinks(remotePrefs.prefs.videoLinks);
            setCompassState(remotePrefs.prefs.compass);
            saveCompass(remotePrefs.prefs.compass);
            setFillAnswerState(remotePrefs.prefs.fillAnswer);
            saveFillAnswer(remotePrefs.prefs.fillAnswer);
          } else if (getVideoLinks() || getCompass() || getFillAnswer()) {
            pushPrefs({
              videoLinks: getVideoLinks(),
              compass: getCompass(),
              fillAnswer: getFillAnswer(),
            }).catch(() => {});
          }
        } catch {
          /* keep local */
        }
        const localRun = getRun();
        const remoteRun = await fetchRun();
        const parsed = remoteRun.run ? parseRun(remoteRun.run) : null;
        if (parsed) parsed.at = remoteRun.updatedAt || parsed.at || 0;
        if (parsed && takeRemoteRun(localRun, parsed, remoteRun.updatedAt || 0)) {
          skipCloud.current = true;
          applyRun(parsed);
          setTimeout(() => {
            skipCloud.current = false;
          }, 400);
        } else {
          skipCloud.current = false;
          if (localRun && runMatters(localRun)) pushRun(localRun).catch(() => {});
        }
      } catch {
        skipCloud.current = true;
      }
    })();
  }, []);

  function setLang(next: Lang) {
    saveLang(next);
    setLangState(next);
    setErr("");
    setKeyOk("");
    const where = window.location.pathname;
    if (where === "/key" || where === "/book" || where === "/before") {
      const u = new URL(window.location.href);
      u.searchParams.set("lang", next);
      window.history.replaceState({}, "", u.pathname + u.search);
    }
  }

  function putSource(text: string, url?: string) {
    const drop = Boolean(repeatChain) && !sameHead(text, repeatHead);
    if (drop) {
      setRepeatChain("");
      setRepeatStar(0);
      setRepeatHead("");
      setRepeatCheck("");
    }
    setSource(text);
    if (url !== undefined) setSourceUrl(url);
    else if (drop) setSourceUrl("");
  }

  function goHome() {
    const where = window.location.pathname;
    if (where === "/key" || where === "/book" || where === "/summary" || where === "/before") {
      window.history.pushState({}, "", `/?lang=${lang}`);
    }
    setPath("/");
    setScreen("home");
  }

  function openBook() {
    if (window.location.pathname !== "/book") {
      window.history.pushState({}, "", `/book?lang=${lang}`);
    }
    setPath("/book");
    setScreen("book");
  }

  function openSummary() {
    if (window.location.pathname !== "/summary") {
      window.history.pushState({}, "", `/summary?lang=${lang}`);
    }
    setPath("/summary");
  }

  function openTopic(id: string) {
    const page = book.find((p) => p.id === id);
    if (!page) return;
    setReading(page);
    setReviewDraft("");
    setScreen("read");
    window.history.pushState({}, "", `/book?lang=${lang}`);
    setPath("/book");
  }

  function openBefore() {
    if (window.location.pathname !== "/before") {
      window.history.pushState({}, "", `/before?lang=${lang}`);
    }
    setPath("/before");
  }

  function openKey() {
    if (window.location.pathname !== "/key") {
      window.history.pushState({}, "", `/key?lang=${lang}`);
    }
    setPath("/key");
  }

  function closeKey() {
    if (window.location.pathname !== "/key") return;
    const back = screen === "book" || screen === "read" ? `/book?lang=${lang}` : `/?lang=${lang}`;
    window.history.pushState({}, "", back);
    setPath(screen === "book" || screen === "read" ? "/book" : "/");
  }

  useEffect(() => {
    const sync = () => {
      const where = window.location.pathname;
      setPath(where);
      if (where === "/book") {
        setScreen((cur) => (cur === "read" ? "read" : "book"));
        return;
      }
      if (where === "/key" || where === "/summary" || where === "/before") return;
      setScreen((cur) => {
        if (cur !== "book" && cur !== "read") return cur;
        return studyScreen(getRun());
      });
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  function setVideoLinksPref(v: boolean) {
    setVideoLinksState(v);
    saveVideoLinks(v);
    if (user) pushPrefs({ videoLinks: v, compass, fillAnswer }).catch(() => {});
  }

  function setCompassPref(v: boolean) {
    setCompassState(v);
    saveCompass(v);
    if (user) pushPrefs({ videoLinks, compass: v, fillAnswer }).catch(() => {});
  }

  function setFillAnswerPref(v: boolean) {
    setFillAnswerState(v);
    saveFillAnswer(v);
    if (user) pushPrefs({ videoLinks, compass, fillAnswer: v }).catch(() => {});
  }

  function applyRun(r: RunSave) {
    if (window.location.pathname !== "/book") {
      setScreen(studyScreen(r));
    }
    setSource(r.source);
    setSourceUrl(r.sourceUrl || "");
    setRepeatChain(r.chain || "");
    setRepeatStar(starLevel(r.keepStar));
    setRepeatHead(r.chainSource || "");
    setStepI(r.stepI);
    setViewI(r.stepI);
    setTooBroad(r.tooBroad);
    setWarning(r.warning);
    setConcepts(r.concepts);
    setTerms(r.terms);
    setPicked(r.picked);
    setTopicPassages(r.topicPassages);
    setConcept(r.concept);
    setExplanation(r.explanation);
    setQa(r.qa);
    setPendingQ(r.pendingQ);
    setAnswer(r.answer);
    setHoles(r.holes);
    setCompassQs(r.compassQs || []);
    setGapSummary(r.gapSummary);
    setSolid(r.solid);
    setPassages(r.passages);
    setMaterialNotes(r.materialNotes);
    setAnalogy(r.analogy);
    setAnalogyFb(r.analogyFb);
    setAltAnalogy(r.altAnalogy || "");
    setFinalText(r.finalText);
    setQuestions(r.questions);
    setAnswers(r.answers);
    setGrade(r.grade);
    setReading(r.readingId ? getBook().find((p) => p.id === r.readingId) || null : null);
  }

  function goStep(i: number) {
    const n = Math.min(6, Math.max(0, i));
    setStepI(n);
    setViewI(n);
  }

  function resetRun() {
    setStepI(0);
    setViewI(0);
    setErr("");
    setTooBroad(false);
    setWarning(null);
    setConcepts([]);
    setTerms([]);
    setPicked([]);
    setTopicPassages([]);
    setTermDraft("");
    setConcept(null);
    setExplanation("");
    setQa([]);
    setPendingQ("");
    setYoungWait(false);
    setAnswer("");
    setHoles([]);
    setCompassQs([]);
    setGapSummary("");
    setSolid(false);
    setPassages([]);
    setMaterialNotes("");
    setAnalogy("");
    setAnalogyFb(null);
    setAltAnalogy("");
    setFinalText("");
    setQuestions([]);
    setAnswers(["", "", ""]);
    setGrade(null);
    setSourceUrl("");
  }

  async function run<T>(name: string, payload: Record<string, unknown>): Promise<T> {
    setBusy(true);
    setErr("");
    try {
      return (await step(name, payload)) as T;
    } catch (e) {
      setErr(e instanceof Error ? e.message : t(lang, "err.generic"));
      throw e;
    } finally {
      setBusy(false);
    }
  }

  function readyToStart(text: string) {
    const raw = text.trim();
    const repeatLink =
      Boolean(repeatChain) && (sameHead(raw, repeatHead) || urlsMatch(raw, sourceUrl));
    if ((videoLinks || repeatLink) && isVideoUrl(raw)) return true;
    return countWords(raw) >= 40;
  }

  async function start() {
    let text = source.trim();
    const pasted = text;
    const linked =
      Boolean(repeatChain) &&
      (sameHead(pasted, repeatHead) || urlsMatch(pasted, sourceUrl) || urlsMatch(pasted, linkRef.current));
    let fromUrl = "";
    const pulling = (videoLinks || linked) && isVideoUrl(pasted);
    if (!getKey() && !envKey) {
      openBefore();
      return;
    }
    if (pulling) {
      fromUrl = pasted;
      setBusy(true);
      setErr("");
      try {
        const pulled = await pullTranscript(pasted);
        text = String(pulled.text || "").trim();
      } catch (e) {
        setErr(e instanceof Error ? e.message : t(lang, "err.generic"));
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    if (fromUrl) {
      if (text.trim().length < 80) {
        setErr(t(lang, "err.VIDEO_NO_CAPTIONS"));
        return;
      }
    } else if (countWords(text) < 40) {
      setErr(t(lang, "err.short"));
      return;
    }
    const keptUrl = fromUrl || (linked ? sourceUrl || linkRef.current : "");
    if (!linked) {
      setRepeatChain("");
      setRepeatStar(0);
      setRepeatHead("");
    }
    setRepeatCheck("");
    resetRun();
    linkRef.current = keptUrl;
    setSource(text);
    setSourceUrl(keptUrl);
    setScreen("run");
    try {
      const data = await run<{
        too_broad: boolean;
        warning: string | null;
        concepts: Concept[];
        terms?: string[];
        topic_passages?: string[];
      }>("focus", { source: text, instruction: instruction.trim() });
      setInstruction("");
      setTooBroad(Boolean(data.too_broad));
      setWarning(data.warning || null);
      setConcepts(data.concepts || []);
      const ground = (data.topic_passages || []).map(String).filter(Boolean);
      setTopicPassages(ground);
      setTerms(
        (data.terms || [])
          .map(cleanTerm)
          .filter((w) => w && !isYouTerm(w))
      );
      setPicked([]);
    } catch {
      setScreen("home");
    }
  }

  function toggleTerm(w: string) {
    if (lookBack) return;
    if (picked.some((p) => sameTerm(p, w))) {
      setPicked(picked.filter((p) => !sameTerm(p, w)));
      return;
    }
    if (isYouTerm(w)) return;
    if (picked.length >= MAX_PICKED) return;
    setPicked([...picked, w]);
  }

  function addTerm() {
    if (lookBack) return;
    const s = cleanTerm(termDraft);
    if (!s || isYouTerm(s)) return;
    const exists = terms.find((x) => sameTerm(x, s));
    if (!exists) setTerms([...terms, s]);
    const label = exists || s;
    if (!picked.some((p) => sameTerm(p, label))) {
      if (picked.length >= MAX_PICKED) return;
      setPicked([...picked, label]);
    }
    setTermDraft("");
  }

  async function pickConcept(c: Concept) {
    if (lookBack) return;
    if (picked.length < 1) return;
    setConcept(c);
    goStep(1);
  }

  function stayWithError(e: unknown, fallback: string) {
    const msg = e instanceof Error ? e.message.trim() : "";
    setErr(msg || fallback);
  }

  async function goYoung() {
    if (lookBack) return;
    if (countWords(explanation) < 40) {
      setErr(t(lang, "err.explainShort"));
      return;
    }
    if (missingTerms(picked, explanation).length) return;
    try {
      const data = await run<{ question: string }>("young", {
        source,
        concept: concept?.name,
        siblings: siblingsOf(concepts, concept),
        terms: picked,
        explanation,
        qa: [],
      });
      const q = String(data.question || "").trim();
      if (!q) throw new Error(t(lang, "young.continueHint"));
      setPendingQ(q);
      goStep(2);
    } catch (e) {
      stayWithError(e, t(lang, "young.continueHint"));
    }
  }

  async function askYoungNext(turns: QA[]) {
    if (lookBack) return;
    if (turns.length >= 3) return;
    setYoungWait(true);
    try {
      const data = await run<{ question: string; ready_for_gaps?: boolean }>("young", {
        source,
        concept: concept?.name,
        siblings: siblingsOf(concepts, concept),
        terms: picked,
        explanation,
        qa: turns,
      });
      const q = String(data.question || "").trim();
      if (!q) throw new Error(t(lang, "young.continueHint"));
      setPendingQ(q);
    } catch (e) {
      setPendingQ("");
      stayWithError(e, t(lang, "young.continueHint"));
    } finally {
      setYoungWait(false);
    }
  }

  async function sendAnswer() {
    if (lookBack) return;
    if (answer.trim().length < 8) return;
    const nextQa = [...qa, { q: pendingQ, a: answer.trim() }];
    setQa(nextQa);
    setAnswer("");
    setPendingQ("");
    if (nextQa.length >= 3) return;
    await askYoungNext(nextQa);
  }

  async function fillQuizFromSource(i: number) {
    if (lookBack) return;
    const q = questions[i];
    if (!q?.prompt) return;
    if (!getKey() && !envKey) {
      openKey();
      setErr(t(lang, "err.needKey"));
      return;
    }
    try {
      const data = await run<{ answer: string }>("quiz_hint", {
        source,
        concept: concept?.name,
        siblings: siblingsOf(concepts, concept),
        terms: picked,
        explanation,
        final: finalText,
        question: q.prompt,
      });
      const text = String(
        data?.answer ||
          (data as { text?: string }).text ||
          (data as { reply?: string }).reply ||
          ""
      ).trim();
      if (text) {
        const n = [...answers];
        n[i] = text;
        setAnswers(n);
        requestAnimationFrame(() => quizAnswerRefs.current[i]?.focus());
      }
    } catch {
      /* keep */
    }
  }

  useEffect(() => {
    setYoungNudge("");
  }, [pendingQ]);

  async function askYoungNudge() {
    if (lookBack || !pendingQ) return;
    if (!getKey() && !envKey) {
      openKey();
      setErr(t(lang, "err.needKey"));
      return;
    }
    try {
      const data = await run<{ nudge: string }>("young_nudge", {
        source,
        concept: concept?.name,
        explanation,
        qa,
        question: pendingQ,
      });
      const text = shortNudge(String(data?.nudge || ""));
      if (text) setYoungNudge(text);
    } catch {
      /* keep */
    }
  }

  async function fillYoungFromSource() {
    if (lookBack) return;
    if (!pendingQ) return;
    if (!getKey() && !envKey) {
      openKey();
      setErr(t(lang, "err.needKey"));
      return;
    }
    try {
      const data = await run<{ answer: string }>("young_hint", {
        source,
        concept: concept?.name,
        explanation,
        qa,
        question: pendingQ,
      });
      const text = String(data?.answer || "").trim();
      if (text) {
        setAnswer(text);
        requestAnimationFrame(() => youngAnswerRef.current?.focus());
      }
    } catch {
      /* keep */
    }
  }

  async function goGaps() {
    if (lookBack) return;
    try {
      const data = await run<{ solid: boolean; summary: string; holes: Hole[] }>("gaps", {
        source,
        concept: concept?.name,
        siblings: siblingsOf(concepts, concept),
        terms: picked,
        explanation,
        qa,
      });
      setSolid(Boolean(data.solid));
      setGapSummary(data.summary || "");
      const nextHoles = data.holes || [];
      setHoles(nextHoles);
      if (compass) setCompassQs(questionsFromHoles(nextHoles));
      goStep(3);
    } catch (e) {
      stayWithError(e, t(lang, "err.generic"));
    }
  }

  async function goMaterial() {
    if (lookBack) return;
    const qs = compass ? liveCompass(compassQs) : [];
    if (compass && holes.length > 0 && qs.length < 1) return;
    try {
      const data = await run<{ passages: Passage[] }>("material", {
        source,
        concept: concept?.name,
        terms: picked,
        explanation,
        holes,
        compassQs: qs,
      });
      setPassages(data.passages || []);
      goStep(4);
    } catch (e) {
      stayWithError(e, t(lang, "err.generic"));
    }
  }

  async function goAnalogy() {
    if (lookBack) return;
    if (compassOn && !allCompassAnswered(compassQs)) return;
    goStep(5);
  }

  function retryExplain() {
    if (lookBack) return;
    if (compassOn && !allCompassAnswered(compassQs)) return;
    setQa([]);
    setPendingQ("");
    setAnswer("");
    goStep(1);
  }

  function addCompassQ() {
    if (lookBack) return;
    if (compassQs.length >= COMPASS_CAP) return;
    setCompassQs([
      ...compassQs,
      { id: `cq${Date.now()}`, text: "", answered: false },
    ]);
  }

  function setCompassText(id: string, text: string) {
    if (lookBack) return;
    setCompassQs(compassQs.map((q) => (q.id === id ? { ...q, text } : q)));
  }

  function dropCompassQ(id: string) {
    if (lookBack) return;
    setCompassQs(compassQs.filter((q) => q.id !== id));
  }

  function toggleCompassAnswered(id: string) {
    if (lookBack) return;
    setCompassQs(
      compassQs.map((q) => (q.id === id ? { ...q, answered: !q.answered } : q))
    );
  }

  async function testAnalogy() {
    if (lookBack) return;
    if (countWords(analogy) < 12) {
      setErr(t(lang, "err.analogyShort"));
      return;
    }
    try {
      const data = await run<{
        maps: string[];
        breaks: string[];
        question: string;
        usable: boolean;
      }>("analogy", {
        source,
        concept: concept?.name,
        explanation,
        materialNotes,
        analogy,
      });
      setAnalogyFb(data);
    } catch {
      /* keep */
    }
  }

  async function otherAnalogy() {
    if (lookBack || !analogyFb) return;
    if (countWords(analogy) < 12) return;
    try {
      const data = await run<{ analogy: string }>("analogy_other", {
        source,
        concept: concept?.name,
        explanation,
        materialNotes,
        analogy,
        analogyFb,
      });
      const text = String(data.analogy || "").trim();
      if (text) setAltAnalogy(text);
    } catch {
      /* keep */
    }
  }

  async function goNail() {
    if (lookBack) return;
    goStep(6);
  }

  async function makeQuiz() {
    if (countWords(finalText) < 30) {
      setErr(t(lang, "err.finalShort"));
      return;
    }
    if (missingTerms(picked, finalText).length) return;
    try {
      const data = await run<{ questions: Question[] }>("quiz", {
        source,
        concept: concept?.name,
        siblings: siblingsOf(concepts, concept),
        terms: picked,
        explanation,
        final: finalText,
        analogy,
        materialNotes,
      });
      setQuestions((data.questions || []).slice(0, 3));
      setAnswers(["", "", ""]);
    } catch {
      /* keep */
    }
  }

  async function gradeIt() {
    try {
      const data = await run<Grade>("grade", {
        source,
        concept: concept?.name,
        siblings: siblingsOf(concepts, concept),
        terms: picked,
        explanation,
        final: finalText,
        analogy,
        materialNotes,
        qa,
        questions,
        answers,
      });
      setGrade(data);
      const still = Boolean(repeatChain);
      const savedUrl = (sourceUrl || linkRef.current || "").trim();
      const page: Page = {
        id: crypto.randomUUID(),
        at: Date.now(),
        concept: concept?.name || "",
        final: finalText,
        score: data.score,
        verdict: data.verdict,
        owned: data.owned,
        still_fake: data.still_fake,
        terms: picked,
        next: data.next,
        answer_faults: data.answer_faults || [],
        masteryEvidence: cleanEvidence(data.mastery_evidence),
        checkQuestion: String(data.check_question || "").trim().slice(0, 800),
        quiz: questions.slice(0, 3).map((q, i) => ({
          id: q.id,
          kind: q.kind,
          prompt: q.prompt,
          answer: answers[i] || "",
        })),
        analogy,
        analogyFb,
        altAnalogy,
        young: qa,
        starred: still ? starLevel(repeatStar) : 0,
        source,
        sourceUrl: savedUrl,
        ...(still ? { chain: repeatChain } : {}),
      };
      if (still) {
        setRepeatChain("");
        setRepeatStar(0);
        setRepeatHead("");
        setRepeatCheck("");
      }
      addPage(page);
      let next = getBook();
      if (user) {
        try {
          next = await pushBook([page]);
        } catch {
          /* keep local */
        }
      }
      setBook(next);
      cacheBook(next);
    } catch {
      /* keep */
    }
  }

  function toggleStar(p: Page) {
    persistPage({ ...p, starred: nextStar(p.starred) });
  }

  function studyAgain(p: Page) {
    const mates = book.filter((x) => x.id !== p.id && chainKey(x) === chainKey(p));
    const seed = againSeed([p, ...mates]);
    if (!seed) return;
    const id = chainKey(p);
    if (!p.chain) void persistPage({ ...p, chain: id });
    const kept = book.reduce(
      (max, x) => (chainKey(x) === id ? Math.max(max, starLevel(x.starred)) : max),
      0
    );
    const url = isVideoUrl(seed) ? seed : "";
    const check = String(p.checkQuestion || "").trim();
    setRepeatChain(id);
    setRepeatStar(starLevel(kept));
    setRepeatHead(seed.slice(0, 80));
    setRepeatCheck(check);
    resetRun();
    linkRef.current = url;
    setSource(seed);
    setSourceUrl(url);
    goHome();
  }

  async function makeMasteryBars(page: Page) {
    try {
      const data = await run<{
        mastery_evidence?: string[];
        check_question?: string;
      }>("mastery", {
        source: page.source || "",
        concept: page.concept,
        final: page.final,
      });
      const masteryEvidence = cleanEvidence(data.mastery_evidence);
      const checkQuestion = String(data.check_question || "").trim().slice(0, 800);
      await persistPage({ ...page, masteryEvidence, checkQuestion });
      setEvidenceDraft(evidenceText(masteryEvidence));
      setCheckDraft(checkQuestion);
    } catch {
      /* keep */
    }
  }

  function saveMasteryFields(
    page: Page,
    next: { masteryEvidence?: string[]; checkQuestion?: string }
  ) {
    const evidence = next.masteryEvidence ?? page.masteryEvidence ?? [];
    const check = next.checkQuestion ?? page.checkQuestion ?? "";
    const same =
      evidenceText(evidence) === evidenceText(page.masteryEvidence) &&
      String(check).trim() === String(page.checkQuestion || "").trim();
    if (same) return;
    void persistPage({
      ...page,
      masteryEvidence: cleanEvidence(evidence),
      checkQuestion: String(check).trim().slice(0, 800),
    });
  }

  async function persistPage(page: Page) {
    setReading(page);
    const local = getBook();
    const pages = local.some((p: Page) => p.id === page.id)
      ? local.map((p: Page) => (p.id === page.id ? page : p))
      : [page, ...local];
    cacheBook(pages);
    setBook(pages);
    if (user) {
      try {
        const remote = await pushBook([page]);
        setBook(remote);
        cacheBook(remote);
        const fresh = remote.find((p: Page) => p.id === page.id);
        if (fresh) setReading(fresh);
      } catch {
        /* keep local */
      }
    }
  }

  function reviewPayload(page: Page, extra: Record<string, unknown>) {
    return {
      concept: page.concept,
      final: page.final,
      score: page.score,
      verdict: page.verdict,
      owned: page.owned,
      still_fake: page.still_fake,
      answer_faults: page.answer_faults,
      next: page.next,
      qa: page.chat || [],
      seed: page.chatSeed || extra.seed || "",
      ...extra,
    };
  }

  async function askReview(page: Page, extra: Record<string, unknown>) {
    const data = await run<{ question: string }>("review", reviewPayload(page, extra));
    const question = String(data?.question || "").trim();
    if (question) await persistPage({ ...page, pendingQ: question });
  }

  async function startReview(seed: string) {
    const text = seed.trim();
    if (!reading || text.length < 3) return;
    if (!getKey() && !envKey) {
      openKey();
      setErr(t(lang, "err.needKey"));
      return;
    }
    setReviewDraft("");
    const nextPage = {
      ...reading,
      chatSeed: reading.chatSeed || text,
    };
    await persistPage(nextPage);
    try {
      await askReview(nextPage, { seed: text, qa: nextPage.chat || [] });
    } catch {
      /* keep */
    }
  }

  async function sendReview() {
    const text = reviewDraft.trim();
    if (!reading || text.length < 8) return;
    if (!getKey() && !envKey) {
      openKey();
      setErr(t(lang, "err.needKey"));
      return;
    }
    if (!reading.pendingQ) {
      await startReview(text);
      return;
    }
    const chat: QA[] = [...(reading.chat || []), { q: reading.pendingQ, a: text }];
    const nextPage = { ...reading, chat, pendingQ: "" };
    setReviewDraft("");
    await persistPage(nextPage);
    try {
      await askReview(nextPage, { qa: chat });
    } catch {
      /* keep */
    }
  }

  async function clearReviewChat() {
    if (!reading) return;
    const empty =
      !reading.chatSeed && !reading.pendingQ && !(reading.chat && reading.chat.length);
    if (empty) return;
    setReviewDraft("");
    await persistPage({
      ...reading,
      chat: [],
      pendingQ: "",
      chatSeed: "",
    });
  }

  async function saveSettings() {
    const model = modelDraft.trim().replace(/^["'`]+|["'`]+$/g, "");
    setModelDraft(model);
    setKey(keyDraft);
    setModel(model);
    setReasoning(reasoningDraft);
    setKeyOk("");
    setErr("");
    setBusy(true);
    try {
      await testKey(keyDraft, model, reasoningDraft);
      setKeyOk(t(lang, "settings.ok"));
      setEnvKey(true);
    } catch (e) {
      setKeyOk("");
      setErr(e instanceof Error ? e.message : t(lang, "err.BAD_KEY"));
    } finally {
      setBusy(false);
    }
  }

  const doneLetters = useMemo(() => {
    const d = new Array(7).fill(false);
    if (concept) d[0] = true;
    if (explanation.trim() && stepI > 1) d[1] = true;
    if (qa.length >= 1 && stepI > 2) d[2] = true;
    if (holes.length + (gapSummary ? 1 : 0) > 0 && stepI > 3) d[3] = true;
    if (materialNotes.trim() && stepI > 4) d[4] = true;
    if (analogy.trim() && stepI > 5) d[5] = true;
    if (grade) d[6] = true;
    return d;
  }, [concept, explanation, qa, holes, gapSummary, materialNotes, analogy, grade, stepI]);

  return (
    <div className="room">
      <div className={`frame ${busy ? "busy" : ""}`}>
        <header className="topbar">
          <a
            className="brand"
            href={`/?lang=${lang}`}
            aria-current={path !== "/key" && path !== "/book" && path !== "/before" && path !== "/summary" && screen === "home" ? "page" : undefined}
            onClick={(e) => {
              e.preventDefault();
              goHome();
            }}
          >
            <strong>FEYNMAN</strong>
            <span>{t(lang, "brand.tag")}</span>
          </a>
          <div className="top-actions">
            <div className="langs" role="group" aria-label="Language">
              {LANGS.map((l) => (
                <button
                  key={l.id}
                  className={l.id === lang ? "on" : ""}
                  onClick={() => setLang(l.id)}
                >
                  {l.label}
                </button>
              ))}
            </div>
            {user ? (
              <button
                className="ghost"
                onClick={async () => {
                  try {
                    await logout();
                  } catch {
                    /* ignore */
                  }
                  setUser(null);
                }}
                title={user.email || user.provider}
              >
                {t(lang, "nav.out")}
              </button>
            ) : (
              <>
                {providers.google && (
                  <a
                    className="ghost auth-ico"
                    href="/api/auth/google"
                    aria-label={t(lang, "auth.google")}
                    title={t(lang, "auth.google")}
                  >
                    <GoogleMark />
                  </a>
                )}
              </>
            )}
            <a
              className={path === "/book" || path === "/summary" || (path !== "/key" && (screen === "book" || screen === "read")) ? "ghost on" : "ghost"}
              href={`/book?lang=${lang}`}
              aria-current={path === "/book" || path === "/summary" || (path !== "/key" && (screen === "book" || screen === "read")) ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                openBook();
              }}
            >
              {t(lang, "nav.book")}
            </a>
            <a className="ghost" href={`/why?lang=${lang}`}>
              {t(lang, "nav.why")}
            </a>
            <a className="ghost" href={`/worth?lang=${lang}`}>
              {t(lang, "nav.worth")}
            </a>
            <a
              className={path === "/key" ? "ghost on" : "ghost"}
              href={`/key?lang=${lang}`}
              aria-current={path === "/key" ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                openKey();
              }}
            >
              {t(lang, "nav.key")}
            </a>
            {busy && <span className="hint" style={{ margin: 0 }}>{t(lang, "nav.thinking")}</span>}
          </div>
        </header>

        <div className="stage">
          {err && <div className="err">{err}</div>}
          {path === "/key" ? (
            <div className="sheet">
              <h2>{t(lang, "settings.title")}</h2>
              <p>
                <button type="button" className="ghost" onClick={openBefore}>
                  {t(lang, "before.fromKey")}
                </button>
              </p>
              <p>{t(lang, "settings.body")}</p>
              <p>
                <a
                  className="key-link"
                  href="https://openrouter.ai/keys"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t(lang, "settings.getKey")}
                </a>
              </p>
              <label>{t(lang, "settings.key")}</label>
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="sk-or-…"
              />
              <label>{t(lang, "settings.model")}</label>
              <select value={modelDraft} onChange={(e) => setModelDraft(e.target.value)}>
                {MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {t(lang, m.labelKey)}
                  </option>
                ))}
                {!MODELS.some((m) => m.id === modelDraft) && modelDraft.trim() && (
                  <option value={modelDraft}>{modelDraft}</option>
                )}
              </select>
              <label>{t(lang, "settings.modelPaste")}</label>
              <input
                value={modelDraft}
                onChange={(e) => setModelDraft(e.target.value)}
                placeholder={t(lang, "settings.modelPh")}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
              />
              <label>{t(lang, "settings.mode")}</label>
              <select
                value={reasoningDraft ? "on" : "off"}
                onChange={(e) => setReasoningDraft(e.target.value === "on")}
              >
                <option value="on">{t(lang, "settings.reasoningOn")}</option>
                <option value="off">{t(lang, "settings.reasoningOff")}</option>
              </select>
              <label className="check">
                <input
                  type="checkbox"
                  checked={videoLinks}
                  onChange={(e) => setVideoLinksPref(e.target.checked)}
                />
                <span>{t(lang, "settings.videoLinks")}</span>
              </label>
              <p className="settings-note">{t(lang, "settings.videoLinksHint")}</p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={compass}
                  onChange={(e) => setCompassPref(e.target.checked)}
                />
                <span>{t(lang, "settings.compass")}</span>
              </label>
              <p className="settings-note">{t(lang, "settings.compassHint")}</p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={fillAnswer}
                  onChange={(e) => setFillAnswerPref(e.target.checked)}
                />
                <span>{t(lang, "settings.fillAnswer")}</span>
              </label>
              <p className="settings-note">{t(lang, "settings.fillAnswerHint")}</p>
              {keyOk && <p className="okmsg">{keyOk}</p>}
              <div className="row">
                <button className="primary" onClick={saveSettings} disabled={busy}>
                  {t(lang, "settings.save")}
                </button>
                <button className="secondary" onClick={closeKey}>
                  {t(lang, "settings.close")}
                </button>
              </div>
            </div>
          ) : path === "/before" ? (
            <BeforePage lang={lang} onBack={goHome} onKey={openKey} />
          ) : path === "/summary" ? (
            <PicturePage
              lang={lang}
              pages={book}
              onBack={openBook}
              onOpen={openTopic}
            />
          ) : (
            <>
          {keyOk && <p className="okmsg">{keyOk}</p>}

          {screen === "home" && path !== "/book" && (
            <div className="hero">
              <div>
                <h1 className="word">
                  FEYN<i>MAN</i>
                </h1>
                <p className="purpose">{t(lang, "home.purpose")}</p>
                <p className="lede">{t(lang, "home.lede")}</p>
                <p className="sub">{t(lang, "home.sub")}</p>
                <div className="letters-legend">
                  {STEPS.map((s, i) => (
                    <small key={i}>
                      {s.letter} {t(lang, `steps.${s.key}.title`)}
                    </small>
                  ))}
                </div>
              </div>
              <div className="home-work">
              {needsKey && (
                <div className="paste before-gate">
                  <h2>{t(lang, "before.homeTitle")}</h2>
                  <p>{t(lang, "before.homeLead")}</p>
                  <button type="button" className="primary" onClick={openBefore}>
                    {t(lang, "before.homeGo")}
                  </button>
                </div>
              )}
              <div className="paste-stack">
              <div className="paste">
                <h2>{t(lang, "home.pasteTitle")}</h2>
                <p>{t(lang, videoLinks ? "home.pasteHintVideo" : "home.pasteHint")}</p>
                {repeatCheck ? (
                  <p className="again-check">{t(lang, "home.againCheck", { text: repeatCheck })}</p>
                ) : null}
                <textarea
                  value={source}
                  onChange={(e) => putSource(e.target.value)}
                  placeholder={
                    videoLinks ? t(lang, "home.pastePhVideo") : t(lang, "home.pastePh")
                  }
                />
              </div>
              <div className="paste steer-card">
                <h2>{t(lang, "home.steerTitle")}</h2>
                <p>{t(lang, "home.steerHint")}</p>
                <textarea
                  className="steer"
                  value={instruction}
                  maxLength={400}
                  onChange={(e) => setInstruction(e.target.value)}
                  placeholder={t(lang, "home.steerPh")}
                />
              </div>
              <div className="paste actions">
                <div className="row">
                  <button
                    className="primary"
                    onClick={() => {
                      if (needsKey) {
                        openBefore();
                        return;
                      }
                      start();
                    }}
                    disabled={busy || (!needsKey && !readyToStart(source))}
                    title={!needsKey && !readyToStart(source) ? t(lang, "wait.source") : undefined}
                  >
                    {needsKey ? t(lang, "before.homeGo") : t(lang, "home.start")}
                  </button>
                  <button
                    className="secondary"
                    onClick={() => {
                      putSource(DEMO[lang]);
                    }}
                  >
                    {t(lang, "home.demo")}
                  </button>
                  <label className="pptx-add" title={t(lang, "home.pptx")}>
                    +
                    <input
                      type="file"
                      accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        if (!file.name.toLowerCase().endsWith(".pptx")) {
                          setErr(t(lang, "err.PPTX_ONLY"));
                          return;
                        }
                        try {
                          const text = await pptxToText(await file.arrayBuffer());
                          if (!text.trim()) {
                            setErr(t(lang, "err.PPTX_EMPTY"));
                            return;
                          }
                          putSource(text, "");
                          setErr("");
                        } catch {
                          setErr(t(lang, "err.PPTX_BAD"));
                        }
                      }}
                    />
                  </label>
                  <WaitNote
                    text={
                      busy && isVideoUrl(source) && (videoLinks || Boolean(repeatChain))
                        ? t(lang, "wait.video")
                        : !busy && !needsKey && !readyToStart(source)
                          ? t(lang, "wait.source")
                          : undefined
                    }
                  />
                </div>
                <div className="meta">
                  <span>{t(lang, "home.words", { n: countWords(source) })}</span>
                  <span>{getKey() || envKey ? t(lang, "home.hasKey") : t(lang, "home.noKey")}</span>
                </div>
              </div>
              </div>
              </div>
            </div>
          )}

          {(screen === "book" || path === "/book") && screen !== "read" && (
            <div>
              <p className="kicker">{t(lang, "book.kicker")}</p>
              <div className="book-head">
                <h1 className="station">{t(lang, "book.title")}</h1>
                {book.length > 0 && (
                  <div className="book-actions">
                    <button
                      type="button"
                      className="ghost book-find"
                      onClick={openSummary}
                      title={t(lang, "book.pictureTip")}
                    >
                      {t(lang, "book.picture")}
                    </button>
                    <button
                      type="button"
                      className="ghost book-find"
                      onClick={() => downloadNotebook(book)}
                      title={t(lang, "book.findTip")}
                    >
                      {t(lang, "book.find")}
                    </button>
                  </div>
                )}
              </div>
              <p className="hint">{t(lang, "book.hint")}</p>
              <p className="hint">{t(lang, user ? "book.cloud" : "book.local")}</p>
              {!user && providers.google && (
                <p className="hint">{t(lang, "auth.hint")}</p>
              )}
              {book.length === 0 && (
                <div className="book-empty">
                  <p className="hint">{t(lang, "book.empty")}</p>
                  <button type="button" className="secondary" onClick={goHome}>
                    {t(lang, "book.emptyGo")}
                  </button>
                </div>
              )}
              <div className="book">
                {groupChains(book).map((g) => (
                  <div
                    key={chainKey(g.latest)}
                    className="page"
                    onClick={() => {
                      setReading(g.latest);
                      setReviewDraft("");
                      setScreen("read");
                    }}
                  >
                    <div className="page-top">
                      <button
                        type="button"
                        className={starClass(g.latest.starred)}
                        aria-pressed={starLevel(g.latest.starred) > 0}
                        aria-label={starTip(lang, g.latest.starred)}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleStar(g.latest);
                        }}
                      >
                        ★
                      </button>
                      {dueAgain(g.latest.starred, g.latest.at) && (
                        <span className="due">{dueLabel(lang, g.latest.at)}</span>
                      )}
                      <b>{g.latest.concept}</b>
                      <span className="page-score">{t(lang, "book.score", { score: g.latest.score ?? 0 })}</span>
                    </div>
                    <div className="page-meta">
                      <small>
                        {new Date(g.latest.at).toLocaleString(LANG_LOCALE[lang])}
                      </small>
                      {g.n > 1 && <span className="times">{countLabel(lang, g.n)}</span>}
                      {againSeed([g.latest, ...g.rest]) && (
                        <button
                          type="button"
                          className="again"
                          onClick={(e) => {
                            e.stopPropagation();
                            studyAgain(g.latest);
                          }}
                        >
                          {t(lang, "book.again")}
                        </button>
                      )}
                    </div>
                    {originUrl([g.latest, ...g.rest]) && (
                      <a
                        className="origin-line"
                        href={asHref(originUrl([g.latest, ...g.rest]))}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="origin-name">{t(lang, "book.from")}</span>
                        <span className="origin">{originUrl([g.latest, ...g.rest])}</span>
                      </a>
                    )}
                    <p>{g.latest.final}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {screen === "read" && reading && (
            <div>
              <p className="kicker">{t(lang, "read.kicker")}</p>
              <h1 className="station">
                <button
                  type="button"
                  className={starClass(reading.starred)}
                  aria-pressed={starLevel(reading.starred) > 0}
                  aria-label={starTip(lang, reading.starred)}
                  onClick={() => toggleStar(reading)}
                >
                  ★
                </button>
                {pageIsLatest(book, reading) && dueAgain(reading.starred, reading.at) && (
                  <span className="due">{dueLabel(lang, reading.at)}</span>
                )}
                {reading.concept}
              </h1>
              <div className="page-meta">
                <p className="hint">
                  {new Date(reading.at).toLocaleString(LANG_LOCALE[lang])}
                </p>
                {chainCount(book, reading) > 1 && (
                  <span className="times">{countLabel(lang, chainCount(book, reading))}</span>
                )}
                {againSeed([reading, ...chainMates(book, reading)]) && (
                  <button type="button" className="again" onClick={() => studyAgain(reading)}>
                    {t(lang, "book.again")}
                  </button>
                )}
              </div>
              {originUrl([reading, ...chainMates(book, reading)]) && (
                <a
                  className="origin-line open"
                  href={asHref(originUrl([reading, ...chainMates(book, reading)]))}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="origin-name">{t(lang, "book.from")}</span>
                  <span className="origin">{originUrl([reading, ...chainMates(book, reading)])}</span>
                </a>
              )}
              {chainMates(book, reading).length > 0 && (
                <div className="past">
                  <p className="past-label">{t(lang, "book.past")}</p>
                  {chainMates(book, reading).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="past-row"
                      onClick={() => {
                        setReading(p);
                        setReviewDraft("");
                      }}
                    >
                      <span>{new Date(p.at).toLocaleString(LANG_LOCALE[lang])}</span>
                      <b>{p.concept}</b>
                      <span>{t(lang, "book.score", { score: p.score ?? 0 })}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="grade" style={{ margin: "8px 0 16px" }}>
                <div className="score">{reading.score ?? 0}</div>
                <div>
                  {reading.verdict && (
                    <p className="lede" style={{ maxWidth: "none", fontSize: 20 }}>
                      {reading.verdict}
                    </p>
                  )}
                  <NoteList
                    title={t(lang, "nail.owned")}
                    items={reading.owned}
                    empty={t(lang, "read.none")}
                    titleClass="okmsg"
                  />
                  <NoteList
                    title={t(lang, "nail.fake")}
                    items={reading.still_fake}
                    empty={t(lang, "read.none")}
                    titleClass="warn"
                    onItem={startReview}
                  />
                  {(reading.terms || []).some((w) => String(w).trim()) && (
                    <p className="grade-words">
                      {t(lang, "read.words")}:{" "}
                      {(reading.terms || [])
                        .map((w) => String(w).trim())
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  )}
                  {(reading.answer_faults || []).length > 0 && (
                    <>
                      <p className="warn">{t(lang, "nail.faults")}</p>
                      <ul>
                        {(reading.answer_faults || []).map((f) => (
                          <li key={f.id}>
                            <b>{quizLabel(lang, f.kind) || f.id}</b> — {f.fault}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {reading.next && (
                    <p className="hint">{t(lang, "nail.next", { text: reading.next })}</p>
                  )}
                  <div className="mastery-bars">
                    <p className="okmsg">{t(lang, "read.evidence")}</p>
                    <textarea
                      className="mastery-edit"
                      rows={3}
                      value={evidenceDraft}
                      placeholder={t(lang, "read.evidencePh")}
                      onChange={(e) => setEvidenceDraft(e.target.value)}
                      onBlur={() => {
                        const masteryEvidence = evidenceFromText(evidenceDraft);
                        setEvidenceDraft(evidenceText(masteryEvidence));
                        saveMasteryFields(reading, { masteryEvidence });
                      }}
                    />
                    {!evidenceDraft.trim() && (
                      <p className="hint">{t(lang, "read.evidenceEmpty")}</p>
                    )}
                    <p className="okmsg">{t(lang, "read.check")}</p>
                    <textarea
                      className="mastery-edit"
                      rows={2}
                      value={checkDraft}
                      placeholder={t(lang, "read.checkPh")}
                      onChange={(e) => setCheckDraft(e.target.value)}
                      onBlur={() => {
                        const checkQuestion = checkDraft.trim().slice(0, 800);
                        setCheckDraft(checkQuestion);
                        saveMasteryFields(reading, { checkQuestion });
                      }}
                    />
                    {!checkDraft.trim() && (
                      <p className="hint">{t(lang, "read.checkEmpty")}</p>
                    )}
                    {!hasMasteryBars(reading) && (
                      <div className="row" style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className="ghost"
                          disabled={busy}
                          title={t(lang, "read.makeBarsHint")}
                          onClick={() => makeMasteryBars(reading)}
                        >
                          {t(lang, "read.makeBars")}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="paper fit">
                <p className="paper-body">{reading.final}</p>
              </div>
              {(reading.sourceUrl || (reading.source || "").trim()) && (
                <div className="source-block">
                  <p className="kicker">{t(lang, "read.source")}</p>
                  {reading.sourceUrl ? (
                    <p>
                      <a
                        href={reading.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {reading.sourceUrl}
                      </a>
                    </p>
                  ) : null}
                  {(reading.source || "").trim() ? (
                    <div className="paper fit source-box">
                      <p className="paper-body">{reading.source}</p>
                    </div>
                  ) : null}
                </div>
              )}
              <p className="hint" style={{ marginTop: 18 }}>
                {t(lang, "read.chatHint")}
              </p>
              <div className="chat" ref={reviewChatRef}>
                {reading.chatSeed ? (
                  <div className="bubble you">{reading.chatSeed}</div>
                ) : null}
                {(reading.chat || []).map((turn, i) => (
                  <div key={i}>
                    <div className="bubble kid">— {turn.q}</div>
                    <div className="bubble you">{turn.a}</div>
                  </div>
                ))}
                {reading.pendingQ &&
                  (reading.chat || [])[(reading.chat || []).length - 1]?.q !== reading.pendingQ && (
                    <div className="bubble kid">— {reading.pendingQ}</div>
                  )}
                <div ref={reviewLastRef} />
              </div>
              <div className="paper fit" style={{ marginTop: 10 }}>
                <textarea
                  value={reviewDraft}
                  onChange={(e) => setReviewDraft(e.target.value)}
                  placeholder={
                    reading.pendingQ ? t(lang, "young.ph") : t(lang, "read.chatPh")
                  }
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") sendReview();
                  }}
                />
              </div>
              <div className="row">
                <button
                  className="primary"
                  onClick={sendReview}
                  disabled={busy || reviewDraft.trim().length < 8}
                  title={
                    !busy && reviewDraft.trim().length < 8 ? t(lang, "wait.reply") : undefined
                  }
                >
                  {t(lang, "read.chatSend")}
                </button>
                <button className="ghost" onClick={openBook}>
                  {t(lang, "read.back")}
                </button>
                <button
                  className="ghost"
                  onClick={clearReviewChat}
                  disabled={
                    busy ||
                    (!reading.chatSeed &&
                      !reading.pendingQ &&
                      !(reading.chat && reading.chat.length))
                  }
                  title={t(lang, "read.chatClearHint")}
                >
                  {t(lang, "read.chatClear")}
                </button>
                <WaitNote
                  text={
                    !busy && reviewDraft.trim().length < 8 ? t(lang, "wait.reply") : undefined
                  }
                />
              </div>
            </div>
          )}

          {screen === "run" && path !== "/book" && (
            <div className={`work ${current.key === "young" || (current.key === "material" && !compassOn) ? "split" : ""} ${lookBack ? "look" : ""}`}>
              <section>
                <p className="kicker">
                  {current.letter} — {stepHint}
                </p>
                <h1 className="station">{stepTitle}</h1>
                {lookBack && <p className="hint">{t(lang, "look.hint")}</p>}

                {current.key === "focus" && (
                  <>
                    <p className="hint">{t(lang, "focus.hint")}</p>
                    {tooBroad && warning && <p className="warn">{warning}</p>}
                    {busy && concepts.length === 0 && (
                      <p className="hint">{t(lang, "focus.cutting")}</p>
                    )}
                    {concepts.length > 0 && (
                      <>
                        <div className="term-chips">
                          {terms.map((w) => (
                            <button
                              key={w}
                              type="button"
                              className={picked.some((p) => sameTerm(p, w)) ? "term on" : "term"}
                              onClick={() => toggleTerm(w)}
                              disabled={lookBack}
                            >
                              {w}
                            </button>
                          ))}
                          {!lookBack && (
                          <form
                            className="term-add"
                            onSubmit={(e) => {
                              e.preventDefault();
                              addTerm();
                            }}
                          >
                            <input
                              value={termDraft}
                              onChange={(e) => setTermDraft(e.target.value)}
                              placeholder={t(lang, "focus.termsPh")}
                              maxLength={48}
                            />
                            <button type="submit" className="ghost">
                              {t(lang, "focus.termsAdd")}
                            </button>
                          </form>
                          )}
                          <SourceHint
                            label={t(lang, "focus.terms")}
                            text={[
                              t(lang, "focus.terms"),
                              picked.length < 1
                                ? t(lang, "focus.termsWait")
                                : picked.length >= MAX_PICKED
                                  ? t(lang, "focus.termsMax")
                                  : "",
                            ]
                              .filter(Boolean)
                              .join("\n\n")}
                          />
                        </div>
                        {picked.length > 0 &&
                          sentencesForPicked(topicPassages.join("\n"), source, picked).map((s) => (
                            <p key={s} className="term-sent">
                              {s}
                            </p>
                          ))}
                        <hr className="term-break" />
                      </>
                    )}
                    <div className="concepts">
                      {concepts.map((c) => (
                        <button
                          key={c.id}
                          className={
                            lookBack
                              ? concept?.id === c.id
                                ? "card pick"
                                : "card off"
                              : picked.length < 1
                                ? "card off"
                                : "card"
                          }
                          onClick={() => pickConcept(c)}
                          disabled={lookBack || picked.length < 1}
                        >
                          <b>{c.name}</b>
                          <span>{c.hook}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {current.key === "explain" && (
                  <>
                    <p className="hint">{t(lang, "explain.hint", { name: concept?.name || "" })}</p>
                    <div className="aloud" role="note">
                      <span className="aloud-mark" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <path
                            fill="currentColor"
                            d="M4 9.2v5.6h3.2L13 20.2V3.8L7.2 9.2H4z"
                          />
                          <path
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            d="M16 8.2a5.2 5.2 0 0 1 0 7.6M18.4 5.6a8.4 8.4 0 0 1 0 12.8"
                          />
                        </svg>
                      </span>
                      <p>
                        <b>{t(lang, "explain.aloudTitle")}</b>
                        {t(lang, "explain.aloud")}{" "}
                        <a
                          href="https://doi.org/10.1016/j.learninstruc.2020.101438"
                          target="_blank"
                          rel="noreferrer"
                        >
                          {t(lang, "explain.aloudCite")}
                        </a>
                      </p>
                    </div>
                    <TermStrip
                      terms={picked}
                      text={explanation}
                      label={t(lang, "terms.cue")}
                    />
                    <div className="paper">
                      <textarea
                        value={explanation}
                        onChange={(e) => setExplanation(e.target.value)}
                        placeholder={t(lang, "explain.ph")}
                        readOnly={lookBack}
                      />
                      <div className="meta">
                        <span>{t(lang, "home.words", { n: countWords(explanation) })}</span>
                        <span>{t(lang, "explain.dontPeek")}</span>
                      </div>
                    </div>
                    {!lookBack && (
                    <div className="row">
                      <button
                        className="primary"
                        onClick={goYoung}
                        disabled={
                          busy ||
                          countWords(explanation) < 40 ||
                          missingTerms(picked, explanation).length > 0
                        }
                        title={
                          missingTerms(picked, explanation).length
                            ? t(lang, "wait.terms", {
                                list: missingTerms(picked, explanation).join(", "),
                              })
                            : countWords(explanation) < 40
                              ? t(lang, "wait.explain")
                              : undefined
                        }
                      >
                        {t(lang, "explain.next")}
                      </button>
                      <WaitNote
                        text={
                          missingTerms(picked, explanation).length
                            ? t(lang, "wait.terms", {
                                list: missingTerms(picked, explanation).join(", "),
                              })
                            : !busy && countWords(explanation) < 40
                              ? t(lang, "wait.explain")
                              : undefined
                        }
                      />
                    </div>
                    )}
                  </>
                )}

                {current.key === "young" && (
                  <>
                    <p className="hint">{t(lang, "young.hint")}</p>
                    <TermStrip
                      terms={picked}
                      text={[explanation, ...qa.map((turn) => turn.a), answer].join("\n")}
                      label={t(lang, "terms.cue")}
                    />
                    <div className="chat" ref={youngChatRef}>
                      {qa.map((turn, i) => (
                        <div key={i}>
                          <div className="bubble kid">— {turn.q}</div>
                          <div className="bubble you">{turn.a}</div>
                        </div>
                      ))}
                      {youngHasNewQ && (
                        <div className="kid-row">
                          <div className="bubble kid">— {pendingQ}</div>
                          {!lookBack && (
                          <>
                          <HintDot
                            quiet
                            on={Boolean(youngNudge)}
                            label={t(lang, "young.nudge")}
                            onClick={askYoungNudge}
                            disabled={busy}
                          />
                          {fillAnswer && (
                            <HintDot
                              label={t(lang, "young.fromText")}
                              onClick={fillYoungFromSource}
                              disabled={busy}
                            />
                          )}
                          </>
                          )}
                        </div>
                      )}
                      {youngHasNewQ && youngNudge && !lookBack && (
                        <p className="nudge" aria-live="polite">{youngNudge}</p>
                      )}
                      <div ref={youngLastRef} />
                    </div>
                    {!lookBack && qa.length < 3 && !youngHasNewQ && (
                      youngWait ? (
                        <p className="hint">{t(lang, "wait.young")}</p>
                      ) : (
                      <>
                        <p className="hint">{t(lang, "young.continueHint")}</p>
                        <div className="row">
                          <button
                            className="primary"
                            onClick={() => askYoungNext(qa)}
                            disabled={busy}
                          >
                            {t(lang, "young.continue")}
                          </button>
                        </div>
                      </>
                      )
                    )}
                    {!lookBack && (qa.length < 3 && youngHasNewQ ? (
                      <>
                        <div className="paper fit" style={{ marginTop: 10 }}>
                          <textarea
                            ref={youngAnswerRef}
                            value={answer}
                            onChange={(e) => setAnswer(e.target.value)}
                            placeholder={t(lang, "young.ph")}
                            onKeyDown={(e) => {
                              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") sendAnswer();
                            }}
                          />
                        </div>
                        <div className="row">
                          <button
                            className="primary"
                            onClick={sendAnswer}
                            disabled={busy || answer.trim().length < 8}
                            title={
                              !busy && answer.trim().length < 8 ? t(lang, "wait.reply") : undefined
                            }
                          >
                            {t(lang, "young.reply")}
                          </button>
                          <WaitNote
                            text={!busy ? t(lang, "wait.rounds", { n: 3 - qa.length }) : undefined}
                          />
                        </div>
                      </>
                    ) : qa.length >= 3 ? (
                      <>
                        <p className="hint">{t(lang, "young.done")}</p>
                        <div className="row">
                          <button className="primary" onClick={goGaps} disabled={busy}>
                            {t(lang, "young.enough")}
                          </button>
                        </div>
                      </>
                    ) : null)}
                  </>
                )}

                {current.key === "gaps" && (
                  <>
                    <p className="hint">{t(lang, "gaps.hint")}</p>
                    <TermStrip
                      terms={picked}
                      text={[explanation, ...qa.map((turn) => `${turn.q} ${turn.a}`)].join("\n")}
                      label={t(lang, "terms.cue")}
                    />
                    {gapSummary && <p className={solid ? "okmsg" : "warn"}>{gapSummary}</p>}
                    <div className="holes">
                      {holes.map((h) => (
                        <div className="hole" key={h.id}>
                          <b>{kindLabel(lang, h.kind)}</b>
                          <q>«{h.quote}»</q>
                          <p>{h.why}</p>
                          <p className="hole-look">
                            <span>{t(lang, "gaps.look", { text: h.look_for })}</span>
                            <SourceHint text={h.in_text} label={t(lang, "gaps.inText")} />
                          </p>
                        </div>
                      ))}
                    </div>
                    {compass && (
                      <div className="compass">
                        <h2 className="compass-title">{t(lang, "compass.title")}</h2>
                        <p className="hint">{t(lang, "compass.copy")}</p>
                        {compassQs.map((q) => (
                          <div className="compass-item" key={q.id}>
                            <input
                              value={q.text}
                              onChange={(e) => setCompassText(q.id, e.target.value)}
                              placeholder={t(lang, "compass.ph")}
                              readOnly={lookBack}
                              maxLength={240}
                            />
                            {!lookBack && (
                              <button
                                type="button"
                                className="ghost"
                                onClick={() => dropCompassQ(q.id)}
                              >
                                {t(lang, "compass.delete")}
                              </button>
                            )}
                          </div>
                        ))}
                        {!lookBack && compassQs.length < COMPASS_CAP && (
                          <button type="button" className="ghost" onClick={addCompassQ}>
                            {t(lang, "compass.add")}
                          </button>
                        )}
                      </div>
                    )}
                    {!lookBack && (
                    <div className="row">
                      <button
                        className="primary"
                        onClick={goMaterial}
                        disabled={
                          busy ||
                          (compass && holes.length > 0 && compassLive.length < 1)
                        }
                        title={
                          compass && holes.length > 0 && compassLive.length < 1
                            ? t(lang, "compass.min")
                            : undefined
                        }
                      >
                        {t(lang, compassOn ? "compass.cta" : "gaps.next")}
                      </button>
                      {compass && holes.length > 0 && compassLive.length < 1 && (
                        <WaitNote text={t(lang, "compass.min")} />
                      )}
                    </div>
                    )}
                  </>
                )}

                {current.key === "material" && (
                  <>
                    <p className="hint">
                      {t(lang, compassOn ? "compass.materialHint" : "material.hint")}
                    </p>
                    {compassOn &&
                      compassLive.map((q) => (
                        <div className="compass-read" key={q.id}>
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={q.answered}
                              disabled={lookBack}
                              onChange={() => toggleCompassAnswered(q.id)}
                            />
                            <span>{q.text}</span>
                          </label>
                          <div className="passages">
                            {passages
                              .filter(
                                (p) => p.question_id === q.id || p.hole_id === q.id
                              )
                              .map((p, i) => (
                                <div className="passage" key={i}>
                                  <i>{p.pointer}</i>
                                  <q>{p.quote}</q>
                                </div>
                              ))}
                          </div>
                        </div>
                      ))}
                    <TermStrip
                      terms={picked}
                      text={materialNotes}
                      label={t(lang, "terms.cue")}
                    />
                    <div className="paper" style={{ minHeight: compassOn ? 140 : 270 }}>
                      <textarea
                        value={materialNotes}
                        onChange={(e) => setMaterialNotes(e.target.value)}
                        placeholder={t(lang, "material.ph")}
                        style={{ minHeight: compassOn ? 120 : 300 }}
                        readOnly={lookBack}
                      />
                    </div>
                    {!lookBack && (
                    <div className="row">
                      {compassOn ? (
                        <>
                          <button
                            className="primary"
                            onClick={retryExplain}
                            disabled={busy || !allCompassAnswered(compassQs)}
                          >
                            {t(lang, "compass.retry")}
                          </button>
                          <button
                            type="button"
                            className="ghost"
                            onClick={() => goStep(3)}
                            disabled={busy}
                          >
                            {t(lang, "compass.edit")}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            className="primary"
                            onClick={goAnalogy}
                            disabled={busy || countWords(materialNotes) < 15}
                            title={
                              countWords(materialNotes) < 15
                                ? t(lang, "wait.material")
                                : undefined
                            }
                          >
                            {t(lang, "material.next")}
                          </button>
                          <WaitNote
                            text={
                              !busy && countWords(materialNotes) < 15
                                ? t(lang, "wait.material")
                                : undefined
                            }
                          />
                        </>
                      )}
                    </div>
                    )}
                  </>
                )}

                {current.key === "analogy" && (
                  <>
                    <p className="hint">
                      {t(lang, "analogy.hint", { name: concept?.name || "…" })}
                    </p>
                    <div className="paper" style={{ minHeight: 140 }}>
                      <textarea
                        value={analogy}
                        onChange={(e) => setAnalogy(e.target.value)}
                        placeholder={t(lang, "analogy.ph")}
                        style={{ minHeight: 120 }}
                        readOnly={lookBack}
                      />
                    </div>
                    {!lookBack && (
                    <div className="row">
                      <button
                        className="primary"
                        onClick={testAnalogy}
                        disabled={busy || countWords(analogy) < 12}
                        title={countWords(analogy) < 12 ? t(lang, "wait.analogy") : undefined}
                      >
                        {t(lang, "analogy.test")}
                      </button>
                      <button
                        className="ghost"
                        onClick={goNail}
                        disabled={!analogyFb}
                        title={!analogyFb ? t(lang, "wait.test") : undefined}
                      >
                        {t(lang, "analogy.next")}
                      </button>
                      <WaitNote
                        text={
                          !busy && countWords(analogy) < 12
                            ? t(lang, "wait.analogy")
                            : !analogyFb
                              ? t(lang, "wait.test")
                              : undefined
                        }
                      />
                    </div>
                    )}
                    {analogyFb && (
                      <div className="holes" style={{ marginTop: 12 }}>
                        {analogyFb.maps?.map((m, i) => (
                          <p key={`m${i}`} className="okmsg">
                            {t(lang, "analogy.maps", { text: m })}
                          </p>
                        ))}
                        {analogyFb.breaks?.map((m, i) => (
                          <p key={`b${i}`} className="warn">
                            {t(lang, "analogy.breaks", { text: m })}
                          </p>
                        ))}
                        {analogyFb.question && (
                          <p className="hint analogy-q">
                            <ThinkHint
                              label={t(lang, "analogy.thinkIcon")}
                              tip={t(lang, "analogy.thinkTip")}
                            />
                            <span>{t(lang, "analogy.q", { text: analogyFb.question })}</span>
                          </p>
                        )}
                        {!lookBack && (
                          <div className="row">
                            <button
                              type="button"
                              className="ghost"
                              onClick={otherAnalogy}
                              disabled={busy}
                            >
                              {t(lang, "analogy.other")}
                            </button>
                          </div>
                        )}
                        {altAnalogy && (
                          <div className="paper fit" style={{ marginTop: 10 }}>
                            <p className="kicker">{t(lang, "analogy.otherLabel")}</p>
                            <p className="paper-body">{altAnalogy}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                {current.key === "nail" && (
                  <>
                    {concept?.name && (
                      <p className="nail-topic">{t(lang, "nail.topic", { name: concept.name })}</p>
                    )}
                    {!questions.length && !grade && (
                      <>
                        <p className="hint">
                          {t(lang, "nail.hint", { name: concept?.name || "" })}
                        </p>
                        <TermStrip
                          terms={picked}
                          text={finalText}
                          label={t(lang, "terms.cue")}
                        />
                        <div className="paper">
                          <textarea
                            value={finalText}
                            onChange={(e) => setFinalText(e.target.value)}
                            placeholder={t(lang, "nail.ph", { name: concept?.name || "…" })}
                          />
                        </div>
                        <div className="row">
                          <button
                            className="primary"
                            onClick={makeQuiz}
                            disabled={
                              busy ||
                              countWords(finalText) < 30 ||
                              missingTerms(picked, finalText).length > 0
                            }
                            title={
                              missingTerms(picked, finalText).length
                                ? t(lang, "wait.terms", {
                                    list: missingTerms(picked, finalText).join(", "),
                                  })
                                : countWords(finalText) < 30
                                  ? t(lang, "wait.final")
                                  : undefined
                            }
                          >
                            {t(lang, "nail.quiz")}
                          </button>
                        </div>
                        <WaitNote
                          text={
                            missingTerms(picked, finalText).length
                              ? t(lang, "wait.terms", {
                                  list: missingTerms(picked, finalText).join(", "),
                                })
                              : !busy && countWords(finalText) < 30
                                ? t(lang, "wait.final")
                                : undefined
                          }
                        />
                      </>
                    )}
                    {questions.length > 0 && !grade && (
                      <>
                        <p className="hint">
                          {t(lang, "nail.closed", { name: concept?.name || "" })}
                        </p>
                        <div className="quiz">
                          {questions.map((q, i) => (
                            <div className="q" key={q.id}>
                              <label>{quizLabel(lang, q.kind)}</label>
                              <div className="q-row">
                                <p>{q.prompt}</p>
                                {fillAnswer && (
                                  <HintDot
                                    label={t(lang, "young.fromText")}
                                    onClick={() => fillQuizFromSource(i)}
                                    disabled={busy}
                                  />
                                )}
                              </div>
                              <textarea
                                ref={(el) => {
                                  quizAnswerRefs.current[i] = el;
                                }}
                                value={answers[i] || ""}
                                onChange={(e) => {
                                  const n = [...answers];
                                  n[i] = e.target.value;
                                  setAnswers(n);
                                }}
                              />
                            </div>
                          ))}
                        </div>
                        <div className="row">
                          <button
                            className="primary"
                            onClick={gradeIt}
                            disabled={busy || answers.some((a) => a.trim().length < 6)}
                            title={
                              answers.some((a) => a.trim().length < 6)
                                ? t(lang, "wait.quiz")
                                : undefined
                            }
                          >
                            {t(lang, "nail.grade")}
                          </button>
                          <WaitNote
                            text={
                              !busy && answers.some((a) => a.trim().length < 6)
                                ? t(lang, "wait.quiz")
                                : undefined
                            }
                          />
                        </div>
                      </>
                    )}
                    {grade && (
                      <div className="grade">
                        <div className="score">{grade.score}</div>
                        <div>
                          <p className="lede" style={{ maxWidth: "none", fontSize: 20 }}>
                            {grade.verdict}
                          </p>
                          {grade.owned?.length > 0 && (
                            <>
                              <p className="okmsg">{t(lang, "nail.owned")}</p>
                              <ul>
                                {grade.owned.map((x, i) => (
                                  <li key={i}>{x}</li>
                                ))}
                              </ul>
                            </>
                          )}
                          {grade.answer_faults && grade.answer_faults.length > 0 && (
                            <>
                              <p className="warn">{t(lang, "nail.faults")}</p>
                              <ul>
                                {grade.answer_faults.map((f) => (
                                  <li key={f.id}>
                                    <b>{quizLabel(lang, f.kind) || f.id}</b> — {f.fault}
                                  </li>
                                ))}
                              </ul>
                            </>
                          )}
                          {grade.still_fake?.length > 0 && (
                            <>
                              <p className="warn">{t(lang, "nail.fake")}</p>
                              <ul>
                                {grade.still_fake.map((x, i) => (
                                  <li key={i}>{x}</li>
                                ))}
                              </ul>
                            </>
                          )}
                          {grade.next && (
                            <p className="hint">{t(lang, "nail.next", { text: grade.next })}</p>
                          )}
                          {cleanEvidence(grade.mastery_evidence).length > 0 && (
                            <>
                              <p className="okmsg">{t(lang, "nail.evidence")}</p>
                              <ul>
                                {cleanEvidence(grade.mastery_evidence).map((x, i) => (
                                  <li key={i}>{x}</li>
                                ))}
                              </ul>
                            </>
                          )}
                          {String(grade.check_question || "").trim() && (
                            <>
                              <p className="okmsg">{t(lang, "nail.check")}</p>
                              <p className="lede" style={{ maxWidth: "none", fontSize: 18 }}>
                                {String(grade.check_question).trim()}
                              </p>
                            </>
                          )}
                          <div className="row">
                            <button className="primary" onClick={goHome}>
                              {t(lang, "nail.new")}
                            </button>
                            <button className="ghost" onClick={openBook}>
                              {t(lang, "nail.book")}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>

              {current.key === "young" && (
                <aside
                  className="panel"
                  style={{
                    background: "transparent",
                    color: "var(--chalk)",
                    boxShadow: "none",
                    border: "1px dashed var(--rule)",
                  }}
                >
                  <p className="kicker">{t(lang, "young.yours")}</p>
                  <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{explanation}</p>
                </aside>
              )}
              {current.key === "material" && !compassOn && (
                <aside>
                  <div className="passages">
                    {passages.map((p, i) => (
                      <div className="passage" key={i}>
                        <i>{p.pointer}</i>
                        <q>{p.quote}</q>
                      </div>
                    ))}
                  </div>
                </aside>
              )}
            </div>
          )}
            </>
          )}
        </div>

        {path !== "/key" && path !== "/before" && (
        <nav className="rail" aria-label={t(lang, "nav.steps")}>
          {STEPS.map((s, i) => (
            <button
              key={i}
              className={`tile ${i === viewI && screen === "run" ? "on" : ""} ${doneLetters[i] ? "done" : ""}`}
              title={`${s.letter} ${t(lang, `steps.${s.key}.title`)}`}
              disabled={screen === "run" && i > stepI}
              onClick={() => {
                if (screen === "run" && i <= stepI) setViewI(i);
              }}
            >
              <b>{s.letter}</b>
              <span>{t(lang, `steps.${s.key}.rail`)}</span>
            </button>
          ))}
        </nav>
        )}
        <p className="foot">
          <a href={`/why?lang=${lang}`}>{t(lang, "foot.name")}</a>
          {" · "}
          <a href={`/worth?lang=${lang}`}>{t(lang, "foot.worth")}</a>
        </p>
      </div>

    </div>
  );
}
