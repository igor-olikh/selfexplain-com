export const STEPS = [
  { letter: "F", key: "focus" },
  { letter: "E", key: "explain" },
  { letter: "Y", key: "young" },
  { letter: "N", key: "gaps" },
  { letter: "M", key: "material" },
  { letter: "A", key: "analogy" },
  { letter: "N", key: "nail" },
] as const;

export type StepKey = (typeof STEPS)[number]["key"];

export type Concept = {
  id: string;
  name: string;
  hook: string;
  size: string;
};

export type Hole = {
  id: string;
  kind: string;
  quote: string;
  why: string;
  look_for: string;
  in_text?: string;
};

export type Passage = {
  hole_id: string | null;
  question_id?: string | null;
  quote: string;
  pointer: string;
};

export type QA = { q: string; a: string };

export type Question = { id: string; kind: string; prompt: string };

export type AnswerFault = {
  id: string;
  kind: string;
  fault: string;
};

export type Grade = {
  score: number;
  verdict: string;
  owned: string[];
  still_fake: string[];
  next: string;
  answer_faults?: AnswerFault[];
  mastery_evidence?: string[];
  check_question?: string;
};

export type Page = {
  id: string;
  at: number;
  concept: string;
  final: string;
  score: number;
  verdict?: string;
  owned?: string[];
  still_fake?: string[];
  terms?: string[];
  next?: string;
  chat?: QA[];
  pendingQ?: string;
  chatSeed?: string;
  starred?: boolean | 0 | 1 | 2;
  source?: string;
  sourceUrl?: string;
  chain?: string;
  answer_faults?: AnswerFault[];
  quiz?: { id: string; kind: string; prompt: string; answer: string }[];
  analogy?: string;
  analogyFb?: { maps: string[]; breaks: string[]; question: string; usable: boolean } | null;
  altAnalogy?: string;
  young?: QA[];
  /** 2–3 concrete, observable criteria of real mastery (not feelings). */
  masteryEvidence?: string[];
  /** One application question that cannot be answered by repeating the source. */
  checkQuestion?: string;
};

export const MODELS = [
  { id: "deepseek/deepseek-v4.1-flash", labelKey: "model.dsv41" },
  { id: "z-ai/glm-5.3-flash", labelKey: "model.glm53" },
  { id: "google/gemini-3.8-flash", labelKey: "model.g38" },
] as const;
