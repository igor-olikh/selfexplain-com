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
  quote: string;
  pointer: string;
};

export type QA = { q: string; a: string };

export type Question = { id: string; kind: string; prompt: string };

export type Grade = {
  score: number;
  verdict: string;
  owned: string[];
  still_fake: string[];
  next: string;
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
};

export const MODELS = [
  { id: "deepseek/deepseek-v4.1-flash", labelKey: "model.dsv41" },
  { id: "z-ai/glm-5.3-flash", labelKey: "model.glm53" },
  { id: "google/gemini-3.8-flash", labelKey: "model.g38" },
  { id: "openrouter/auto", labelKey: "model.auto" },
  { id: "z-ai/glm-5.2:free", labelKey: "model.glm52" },
  { id: "deepseek/deepseek-v4-flash", labelKey: "model.dsv4" },
  { id: "deepseek/deepseek-v4-pro", labelKey: "model.dsv4pro" },
  { id: "openai/gpt-5.6-luna", labelKey: "model.luna" },
  { id: "google/gemini-3.7-flash", labelKey: "model.g37" },
  { id: "openai/gpt-4o-mini", labelKey: "model.mini" },
  { id: "openai/gpt-4.1-mini", labelKey: "model.41" },
  { id: "google/gemini-2.5-flash", labelKey: "model.flash" },
  { id: "anthropic/claude-sonnet-4", labelKey: "model.sonnet" },
  { id: "deepseek/deepseek-chat", labelKey: "model.deepseek" },
] as const;
