export const STEPS = [
  { letter: "F", key: "focus", title: "Фокус", hint: "одна идея, не глава" },
  { letter: "E", key: "explain", title: "Из памяти", hint: "книга закрыта" },
  { letter: "Y", key: "young", title: "Юный ум", hint: "учишь двенадцатилетнего" },
  { letter: "N", key: "gaps", title: "Найти дыры", hint: "где ты врёшь себе" },
  { letter: "M", key: "material", title: "Материал", hint: "назад только к дырам" },
  { letter: "A", key: "analogy", title: "Аналогия", hint: "сжать в образ" },
  { letter: "N", key: "nail", title: "Намертво", hint: "заново и проверка" },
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
};

export const MODELS = [
  { id: "openai/gpt-4o-mini", label: "GPT-4o mini — дёшево, хватает" },
  { id: "openai/gpt-4.1-mini", label: "GPT-4.1 mini" },
  { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash — быстро" },
  { id: "anthropic/claude-sonnet-4", label: "Claude Sonnet — сильнее, дороже" },
  { id: "deepseek/deepseek-chat", label: "DeepSeek — дёшево" },
] as const;
