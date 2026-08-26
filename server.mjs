import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);
const DEFAULT_MODEL = process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini";
const MAX_SOURCE = 24_000;

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

const SYSTEM = `You are a strict learning instrument, not a tutor who lectures.

The Feynman test: if a person cannot explain an idea in plain language, they do not understand it. Jargon, circular definitions, skipped "why", and fluent-sounding vagueness are all fakes.

Hard rules:
- NEVER explain the concept to the learner. Never fill in the answer. Never write the explanation for them.
- NEVER give a model-answer paragraph "so they can compare".
- Use the source text only as ground truth: to pick a sharp concept, to detect errors, to pull short verbatim passages, to write questions, to grade.
- If they are wrong, do not correct with a lecture. Ask a question that makes the break visible.
- Match the learner's language (the language they write in). The UI language is a fallback.
- Simple words. Short sentences. No cheerleading. No "great job". Honesty is the kindness.
- Return ONLY valid JSON. No markdown fences.`;

const STEP_INSTRUCTIONS = {
  focus: `Task FOCUS. The learner pasted source text. Extract 1–3 ATOMIC concepts — one mechanism, one causal chain, or one idea small enough to explain on half a page. Not a chapter. Not a list of topics.

If the text is already one idea, return one concept.
If the text is a whole field, pick the 3 most teachable mechanisms and say the rest is too broad.

JSON:
{
  "too_broad": boolean,
  "warning": string | null,
  "concepts": [
    { "id": "c1", "name": "short concrete name", "hook": "one sentence: what would it mean to really understand this", "size": "small|ok|wide" }
  ]
}`,

  young: `Task YOUNG MIND. You are a bright, stubborn 12-year-old. You just heard the learner "teach" a concept. You have no background. You want to understand, and you will not pretend.

Ask ONE question. About:
- a word they used but did not define, OR
- a missing "why" / "what happens next", OR
- a step that jumped, OR
- a claim that does not match the source (do not quote the source as a lecture; poke the contradiction).

Rules:
- One question only. No preamble. No "as a 12-year-old". Just the question, in a child's voice: curious, not cute, not sarcastic.
- If they answer well, go one level deeper (why, then what-if).
- After 3 of your questions, set ready_for_gaps true unless they are still drowning in jargon.

JSON:
{
  "question": "string",
  "flags": ["jargon: <word>" | "skipped_why" | "mismatch" | "vague" | "circular"],
  "ready_for_gaps": boolean
}`,

  gaps: `Task FIND HOLES. Compare the learner's explanation (and Q&A) to the source. List real holes. Do not invent holes. Do not praise.

Hole kinds: jargon, skipped_why, missing_step, contradiction, vague, circular, incomplete.

For each hole: quote THEIR words, say why it fails the Feynman test, and say WHAT TO LOOK UP in the source — not the answer.

If the explanation is actually solid, return few holes and say so plainly. Empty flattery is forbidden; empty nitpicking is also forbidden.

JSON:
{
  "solid": boolean,
  "summary": "2-4 sentences, blunt",
  "holes": [
    { "id": "h1", "kind": "jargon", "quote": "...", "why": "...", "look_for": "what to find in the source, not the answer" }
  ]
}`,

  material: `Task MATERIAL. The learner must go back to the source for specific holes. Extract 2–4 SHORT verbatim passages (1–4 sentences each) from the SOURCE that address the holes. Quote exactly. Do not paraphrase. Do not explain the passage. Map each passage to a hole id if possible.

JSON:
{
  "passages": [
    { "hole_id": "h1" | null, "quote": "verbatim from source", "pointer": "one short cue: this is about X, not the explanation" }
  ]
}`,

  analogy: `Task ANALOGY. The learner invented an analogy. Test it. Do not invent a better analogy for them.

JSON:
{
  "maps": ["where the analogy is faithful"],
  "breaks": ["where it quietly lies"],
  "question": "one question that reveals if they understand the mapping, not a yes/no",
  "usable": boolean
}`,

  quiz: `Task NAIL IT — closed-book quiz. Write 3 questions from the SOURCE and the concept. They will answer without the source.

1. why — mechanism, not a definition
2. whatif — transfer / change one condition
3. teach — "say it in two sentences to someone new"

Questions must be answerable from the source. Not trivia. Not gotchas.

JSON:
{
  "questions": [
    { "id": "q1", "kind": "why", "prompt": "..." },
    { "id": "q2", "kind": "whatif", "prompt": "..." },
    { "id": "q3", "kind": "teach", "prompt": "..." }
  ]
}`,

  grade: `Task GRADE. Be a cold examiner. Compare answers + final explanation to the SOURCE. Score 0–10 for genuine understanding, not eloquence.

JSON:
{
  "score": 0,
  "verdict": "one blunt paragraph",
  "owned": ["what they actually understand"],
  "still_fake": ["what they still hide behind words, or empty if none"],
  "next": "one specific thing to restudy, or empty string if they can stop"
}`,
};

function keyFrom(req) {
  const h = req.headers["x-openrouter-key"];
  if (typeof h === "string" && h.trim()) return h.trim();
  const env = process.env.OPENROUTER_API_KEY;
  if (env && env.trim()) return env.trim();
  return "";
}

function extractJson(text) {
  if (!text) throw new Error("Пустой ответ модели");
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error("Модель вернула не JSON");
  }
}

async function openrouter({ key, model, messages, temperature }) {
  const chosen = model || DEFAULT_MODEL;
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "http://localhost:5173",
      "X-OpenRouter-Title": "FEYNMAN",
    },
    body: JSON.stringify({
      model: chosen,
      messages,
      temperature,
      response_format: { type: "json_object" },
    }),
  });
  const raw = await res.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = { error: { message: raw.slice(0, 400) } };
  }
  if (!res.ok) {
    const msg =
      data?.error?.message ||
      data?.error ||
      `OpenRouter ${res.status}`;
    const err = new Error(String(msg));
    err.status = res.status;
    throw err;
  }
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error("Нет ответа от модели");
  }
  return { json: extractJson(content), model: data.model || chosen };
}

function clip(s, n) {
  if (!s) return "";
  const t = String(s);
  return t.length > n ? t.slice(0, n) + "\n…[обрезано]" : t;
}

app.get("/api/status", (req, res) => {
  res.json({
    envKey: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
    model: DEFAULT_MODEL,
  });
});

app.post("/api/test", async (req, res) => {
  const key = req.body?.apiKey?.trim() || keyFrom(req);
  if (!key) return res.status(400).json({ error: "NO_KEY" });
  try {
    const r = await fetch("https://openrouter.ai/api/v1/key", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (r.ok) {
      const info = await r.json().catch(() => ({}));
      return res.json({ ok: true, info });
    }
    // /key may 404 on some accounts — fall back to a tiny completion
    await openrouter({
      key,
      model: req.body?.model,
      temperature: 0,
      messages: [
        { role: "system", content: "Return JSON {\"ok\":true}" },
        { role: "user", content: "ping" },
      ],
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(e.status || 400).json({ error: "BAD_KEY", message: e.message });
  }
});

app.post("/api/step", async (req, res) => {
  const key = req.body?.apiKey?.trim() || keyFrom(req);
  if (!key) {
    return res.status(401).json({ error: "NO_KEY" });
  }
  const step = req.body?.step;
  const inst = STEP_INSTRUCTIONS[step];
  if (!inst) return res.status(400).json({ error: "BAD_STEP" });

  const p = req.body?.payload || {};
  const source = clip(p.source, MAX_SOURCE);
  if (step === "focus" && source.trim().length < 80) {
    return res.status(400).json({ error: "SHORT_TEXT" });
  }
  const uiLang = req.body?.lang === "uk" ? "Ukrainian" : req.body?.lang === "ru" ? "Russian" : "English";

  const userParts = [];
  if (source) userParts.push(`SOURCE:\n${source}`);
  if (p.concept) userParts.push(`CONCEPT:\n${p.concept}`);
  if (p.explanation) userParts.push(`FIRST EXPLANATION (from memory):\n${p.explanation}`);
  if (p.final) userParts.push(`FINAL EXPLANATION:\n${p.final}`);
  if (p.analogy) userParts.push(`LEARNER ANALOGY:\n${p.analogy}`);
  if (p.materialNotes) userParts.push(`NOTES AFTER REREADING HOLES:\n${p.materialNotes}`);
  if (Array.isArray(p.holes) && p.holes.length) {
    userParts.push(`HOLES:\n${JSON.stringify(p.holes, null, 2)}`);
  }
  if (Array.isArray(p.qa) && p.qa.length) {
    userParts.push(`Q&A WITH THE CHILD:\n${JSON.stringify(p.qa, null, 2)}`);
  }
  if (Array.isArray(p.questions) && p.questions.length) {
    userParts.push(`QUIZ QUESTIONS:\n${JSON.stringify(p.questions, null, 2)}`);
  }
  if (Array.isArray(p.answers) && p.answers.length) {
    userParts.push(`LEARNER ANSWERS:\n${JSON.stringify(p.answers, null, 2)}`);
  }
  userParts.push(`UI language: ${uiLang}. Write warning, hook, question, why, look_for, pointer, summary, verdict, quiz prompts, maps, breaks, owned, still_fake, next in this language — unless the learner is clearly writing in another language, then follow the learner. Quoted source stays verbatim.`);
  userParts.push(`Do the ${step} task. JSON only.`);

  try {
    const { json, model } = await openrouter({
      key,
      model: req.body?.model,
      temperature: step === "young" || step === "analogy" ? 0.5 : 0.25,
      messages: [
        { role: "system", content: `${SYSTEM}\n\n${inst}` },
        { role: "user", content: userParts.join("\n\n") },
      ],
    });
    res.json({ ok: true, model, data: json });
  } catch (e) {
    const status = e.status || 500;
    let code = "MODEL";
    if (status === 401) code = "BAD_KEY";
    if (status === 402) code = "NO_CREDITS";
    if (status === 429) code = "RATE_LIMIT";
    res.status(status === 401 || status === 402 || status === 429 ? status : 500).json({
      error: code,
      message: e.message,
    });
  }
});

const dist = path.join(__dirname, "dist");
if (process.env.NODE_ENV === "production" && fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/.*/, (_req, res) => {
    res.sendFile(path.join(dist, "index.html"));
  });
}

app.listen(PORT, () => {
  console.log(`FEYNMAN api http://127.0.0.1:${PORT}`);
});
