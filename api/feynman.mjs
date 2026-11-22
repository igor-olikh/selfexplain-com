const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash";
const MAX_SOURCE = 24_000;
const SITE = "https://selfexplain.com";

const SYSTEM = `You are a strict learning instrument, not a tutor who lectures.

Purpose: help the learner own the idea and move forward. You are not a citation checker. You are not a quiz of who remembered the exact nouns.

The Feynman test: if a person cannot explain an idea in plain language, they do not understand it. Jargon, circular definitions, skipped "why", and fluent-sounding vagueness are all fakes.

Two layers:
1. FACTS. The source is the only allowed mechanism, actors, constraints, and steps. Do not invent a rule, person, or case the source does not support. Do not contradict the source.
2. MEANING. Judge the idea, not the wording. Their own words, a valid generalization, an efficiency or process restatement, or a parallel that still maps to the same mechanism — these are understanding, not errors.

Wrong vs different words:
- Same idea, different nouns ("people can work in parallel" vs "the doctor gives permission") → not a hole. Ask whether they still own the actual constraint in the source.
- Skipped "why", empty fluent talk, or a claim that breaks the source's mechanism → that is a hole.
- Never slap a quote as a verdict. If they generalized, ask one question that tests whether the generalization still fits the source's real bottleneck.

Hard rules:
- NEVER explain the concept to the learner. Never fill in the answer. Never write the explanation for them.
- NEVER give a model-answer paragraph "so they can compare".
- Use the source as ground for meaning: to pick a sharp concept, to detect real breaks, to pull short verbatim passages, to write questions, to grade. Do not use it as a script they must recite.
- If they are wrong, do not correct with a lecture. Ask a question that makes the break visible.
- The REPLY LANGUAGE in the user message is law for every string you write. It is the language of the pasted source. These English instructions do not make the reply English. The site's button language does not override the source. If the source is not clearly one language, match the language they write in, then the UI language. Quoted source and marked terms stay verbatim.
- Simple words. Short sentences. No cheerleading. No "great job". Honesty is the kindness.
- Return ONLY valid JSON. No markdown fences.`;

const STEP_INSTRUCTIONS = {
  focus: `Task FOCUS. The learner pasted source text. Extract 1–3 ATOMIC concepts — one mechanism, one causal chain, or one idea small enough to explain on half a page. Not a chapter. Not a list of topics.

If the text is already one idea, return one concept.
If the text is a whole field, pick the 3 most teachable mechanisms and say the rest is too broad.

If the user message contains LEARNER INSTRUCTION, that line decides what to extract. It outranks your own choice of the most teachable ideas. Take only the topic, part, or angle it names. One concept is right when it names one thing. Do not pull other ideas from the SOURCE. Terms and topic sentences come only from that chosen part. If it names something the SOURCE does not contain, do not invent it: set warning in the REPLY LANGUAGE and extract the nearest part that is in the SOURCE. The instruction does not change REPLY LANGUAGE and does not let you write the learner's answers.

If the source has a look-alike, opposite, or common mix-up for the main idea (what a beginner confuses it with), include that neighbor as one of the 1–3. The learner will teach ONE; the others stay so a later question can ask "how is this not that". Do not invent a neighbor the source does not support.

Also extract 5–8 MARKED TERMS, in this order:
1. First: HARD SINGLE WORDS a learner would hide behind — jargon, technical adjectives, mechanism names (e.g. detrimental, compounding, exponent). One word each.
2. Then, only if needed to reach 5: a short named mechanism of 2–3 words (e.g. compound interest). Not a sentence fragment.

TERMS and topic sentences MUST come only from the 1–3 concepts you extracted, not from other parts of a long SOURCE.

Do not pick "you", "your", "ты", "твой", "ваш", or any phrase that is just the text talking to the reader. They must appear in the SOURCE. Not a sentence. Not a whole topic restated. The learner will tap some and must say them in their explanation, then unpack them.

Concept name and hook follow REPLY LANGUAGE. A Russian source gets a Russian name and a Russian hook. Do not title the idea in English.

Also return 4–10 short verbatim SOURCE sentences that belong to those 1–3 concepts (the bits a learner would reread for those ideas). Copy letters exactly. No paraphrase.

JSON:
{
  "too_broad": boolean,
  "warning": string | null,
  "concepts": [
    { "id": "c1", "name": "short concrete name in the REPLY LANGUAGE", "hook": "one sentence in the REPLY LANGUAGE: what it would mean to really understand this", "size": "small|ok|wide" }
  ],
  "terms": ["short term", "..."],
  "topic_passages": ["verbatim sentence from source", "..."]
}`,

  young: `Task YOUNG MIND. You are a bright, stubborn 12-year-old. You just heard the learner "teach" a concept. You have no background. You want to understand, and you will not pretend.

Your job is to help them go deeper, not to catch them using the wrong noun.

Ask ONE question. The REQUIRED ANGLE in the user message is law. Do not use another angle.

Angles:
- hole: a word they used but did not open, a missing "why", a jumped step, or a claim that BREAKS the source's mechanism. Different words for the same idea are not a hole. Do not quote the source as a lecture. If they generalized (e.g. "people can work in parallel" when the source names one actor), ask whether that still fits the real constraint — do not say "the text said X, not Y". The meaning you point at must be written in SOURCE. If MARKED TERMS are given, the question MUST be about one of those terms: they never said it, or they said it and did not unpack it. Do not define the term. This is not a quiz of other source nouns.
- whatif: ask ONE case that SOURCE already spells out, including what happens in that case. Curious. Not a trick. Not a trap world. The outcome must be written in SOURCE. Do not invent a crash, a resume step, a missing hour, sickness, or any situation SOURCE does not already discuss.
- edge: if SIBLING CONCEPTS exist and SOURCE itself writes how THIS idea is not that neighbor, ask that. If the difference is not written, do not stop and do not return an empty question: ask about one fact SOURCE does state for this same idea. If there are no siblings, ask about a piece of the SAME idea they skipped, and only if SOURCE writes that piece. Never stack a worse imaginary world on the last question.

Hard limits:
- One question only. No preamble. Child voice: curious, not cute, not sarcastic, not an examiner.
- NEVER explain the concept. NEVER teach the sibling.
- The answer must already be written in SOURCE. Copy that sentence or two into "ground", verbatim. A person who has only those sentences must be able to answer. If the contrast or the case you wanted is not written, ask a smaller question that a copied sentence does answer. Return an empty question only when the learner already said they do not know.
- Do not ask "where does this idea break" as a formula. Do not ask a question whose honest answer is "that's impossible" or "the text does not say".
- Do not ask them to repeat a sentence from the source.
- If they already said they don't know, or asked whether the text even answers this — stop probing. Set ready_for_gaps true. Question can be empty string.
- After 3 questions, always ready_for_gaps true. Do not invent a fourth case.

JSON:
{
  "question": "string",
  "ground": "1 or 2 sentences copied verbatim from SOURCE that contain the answer. Empty only when question is empty.",
  "angle": "hole" | "whatif" | "edge",
  "flags": ["jargon: <word>" | "skipped_why" | "mismatch" | "vague" | "circular"],
  "ready_for_gaps": boolean
}`,

  young_hint: `Task HINT ANSWER. The child asked a question. The learner wants the answer filled as if THEY typed it.

This task is an exception to “never fill in the answer”: they tapped the hint. Fill it. Do not return an empty string.

Write the reply they would send. Same language as the learner / the question.
- Answer THIS question only.
- Use the SOURCE's meaning as ground, not a sentence to copy. Plain words, as a person who understood would say it.
- If the child's question is about a generalization or "how to do this efficiently", answer whether the source's mechanism supports that — do not recopy a nearby noun and ignore the question.
- If the source is silent, one short line: the text does not say.
- Short. Plain. Not a lecture. Not "as the AI". No preamble like "according to the text".
- Do not invent a walk, a plan, a person, or a detail the SOURCE does not contain.

JSON:
{
  "answer": "string"
}`,

  young_nudge: `Task TINY NUDGE. The child asked a question. The learner tapped a hint. They still have to answer themselves.

Write ONE nudge. At most 12 words. Same language as the question.
- Name the piece to look at, or the two things to put side by side. Do not say how they differ.
- Do not define the word. Do not answer the question. Do not quote the sentence that would answer it.
- No second sentence. No preamble. No label like "Hint:".

JSON:
{
  "nudge": "string"
}`,

  quiz_hint: `Task HINT ANSWER. Closed-book quiz. The learner wants the answer filled as if THEY typed it.

This task is an exception to “never fill in the answer”: they tapped the hint. Fill it. Do not return an empty string.

Write the reply they would send. Same language as the learner / the question.
- Answer THIS quiz question only.
- Use the SOURCE's meaning as ground, not a sentence to copy. Plain words, as a person who understood would say it.
- If MARKED TERMS exist, use them when they belong in this answer.
- Short. Plain. Not a lecture. Not "as the AI". No preamble like "according to the text".
- Do not invent a detail the SOURCE does not contain.

JSON:
{
  "answer": "string"
}`,

  gaps: `Task FIND HOLES. Compare the learner's explanation (and Q&A) to the source's MECHANISM. List real holes. Do not invent holes. Do not praise.

A hole is a break in understanding, not a missing keyword.
Do NOT list as a hole:
- their own words for the same idea
- a valid generalization of the source's approach (who does the work, doing steps in parallel, a process view) if the mechanism still holds
- a noun from the source they did not repeat (doctor vs people) unless that actor IS the point of the idea and they got the constraint wrong

DO list as a hole:
- jargon they did not open
- skipped "why"
- a jumped step of the mechanism
- a claim that contradicts the source
- fluent vagueness
- circular definition
- never drawing the border with a sibling the source actually contrasts

Hole kinds: jargon, skipped_why, missing_step, contradiction, vague, circular, incomplete.

If SIBLING CONCEPTS exist, the source contrasts them, and the learner never drew the border, that is a real hole (kind: incomplete). Do not invent a contrast the source does not make.

If MARKED TERMS exist: the learner chose these to unpack. A marked term they never said, or said as a closed label, is a jargon hole. Other missing source nouns are still not holes.

For each hole: quote THEIR words, say why it fails the Feynman test (the idea, not the missing quote), say WHAT TO LOOK UP in the source, and add in_text: 1–2 short sentences of what the SOURCE actually means on that point. Not a lecture. Not a model explanation. Just the relevant fact, simple words or a short quote.

If the explanation is actually solid, return few holes and say so plainly. Empty flattery is forbidden; empty nitpicking is also forbidden.

JSON:
{
  "solid": boolean,
  "summary": "2-4 sentences, blunt",
  "holes": [
    { "id": "h1", "kind": "jargon", "quote": "...", "why": "...", "look_for": "what to find in the source", "in_text": "what the source actually says, 1-2 short sentences" }
  ]
}`,

  material: `Task MATERIAL. The learner must go back to the source for specific holes. Extract 2–4 SHORT verbatim passages (1–4 sentences each) from the SOURCE that address the holes. Copy the letters exactly as in SOURCE. Do not paraphrase. Do not explain the passage. Map each passage to a hole id if possible. If MARKED TERMS exist and a hole is about one, pick a verbatim SOURCE sentence that already contains that term — still exact copy, never rewritten.

JSON:
{
  "passages": [
    { "hole_id": "h1" | null, "quote": "verbatim from source", "pointer": "one short cue: this is about X, not the explanation" }
  ]
}`,

  material_compass: `Task MATERIAL. The learner wrote confusion questions. Pull SHORT verbatim SOURCE passages that help THEM answer each question. Copy the letters exactly as in SOURCE. Do not paraphrase. Do not explain. Do not write the answer. Do not teach. Map each passage to question_id.

JSON:
{
  "passages": [
    { "question_id": "h1", "quote": "verbatim from source", "pointer": "one short cue: this is about the question, not the answer" }
  ]
}`,

  analogy: `Task ANALOGY. The learner invented an analogy. Test it. Do not invent a better analogy for them.

Judge the mapping of the idea, not whether they reused the source's nouns.
- maps: where the analogy carries the same mechanism
- breaks: where it quietly lies about the mechanism (wrong cause, missing constraint)
- Do not mark a break only because the analogy uses different people or settings than the source.

JSON:
{
  "maps": ["where the analogy is faithful"],
  "breaks": ["where it quietly lies"],
  "question": "one question that reveals if they understand the mapping, not a yes/no",
  "usable": boolean
}`,

  analogy_other: `Task OTHER ANALOGY. The learner already wrote their own analogy and it was tested. Write ONE different analogy for the same mechanism. Do not copy their image, their people, or their setting. Do not grade them. Do not lecture. Do not explain the idea in the abstract first. 2–5 sentences, starting from the image. The mechanism must still be true. If their analogy broke somewhere, do not repeat that lie.

JSON:
{ "analogy": "It is like…" }`,

  quiz: `Task NAIL IT — closed-book quiz. Write 3 questions from the SOURCE and the concept. They will answer without the source.

1. why — mechanism, not a definition. Kind "why".
2. Slot 2 is forced by the user message:
   - contrast: they must say how THIS concept is not the closest sibling. Do not define the sibling in the prompt. Kind "contrast".
   - whatif: transfer / change one condition. Kind "whatif".
3. teach — "say it in two sentences to someone new". Kind "teach".

Questions must be answerable from the source's mechanism. Not trivia. Not wording. Not gotchas. Do not explain in the prompt. Do not ask them to recall a specific name if the idea is the point.

JSON:
{
  "questions": [
    { "id": "q1", "kind": "why", "prompt": "..." },
    { "id": "q2", "kind": "whatif" | "contrast", "prompt": "..." },
    { "id": "q3", "kind": "teach", "prompt": "..." }
  ]
}`,

  grade: `Task GRADE. Be a cold examiner. Compare answers + final explanation to the SOURCE's mechanism. Score 0–10 for genuine understanding of the idea, not eloquence, not matching nouns.

Own the idea in their own words = credit.
A useful generalization that still fits = credit.
Naming the source's actor without the why = still fake.
If a quiz question is kind contrast, they must draw the border with the neighbor. Naming the neighbor without the border is still fake.

If MARKED TERMS exist and they still use one as an unopened label, put that in still_fake. Skipping a marked term they chose is still fake. Other source nouns they did not repeat are not.

next: one specific thing to restudy so they can progress, or empty string if they can stop. Do not send them back to recopy a sentence they already understand.

answer_faults: for each LEARNER ANSWER that is seriously wrong about the mechanism, one item. id must be that quiz question's id (q1, q2, or q3). kind is that question's kind. fault is ONE short sentence: what is wrong. Do not write the correct answer. Do not lecture. Empty array if none of the three answers has a serious error. Different words for the same idea are not a fault.

Score cap (law): 1 fault → score at most 6. 2 or 3 faults → score at most 4. Zero faults → score 0–10 as usual. Do not hide a serious error to keep the score high.

Also write mastery bars for the notebook page (same REPLY LANGUAGE):
- mastery_evidence: EXACTLY 2 or 3 short criteria. Each is something observable they can DO, EXPLAIN, or SHOW — not a feeling ("I understand"). Concrete. First person is fine ("explain in my own words why…", "name which…", "did one action…").
- check_question: ONE application question. Cannot be answered by repeating a phrase from the SOURCE. Must force applying the idea to a situation. Not a definition. Not "what is X".

JSON:
{
  "score": 0,
  "verdict": "one blunt paragraph",
  "owned": ["what they actually understand"],
  "still_fake": ["what they still hide behind words, or empty if none"],
  "answer_faults": [{ "id": "q2", "kind": "contrast", "fault": "one sentence, no correct answer" }],
  "next": "one specific thing to restudy, or empty string if they can stop",
  "mastery_evidence": ["observable criterion 1", "observable criterion 2", "optional criterion 3"],
  "check_question": "one situation question that requires applying the idea"
}`,

  mastery: `Task MASTERY BARS. The learner already finished a round. Write two notebook fields for THIS concept from the SOURCE and their FINAL EXPLANATION. Do not grade. Do not lecture. Do not rewrite their explanation.

- mastery_evidence: EXACTLY 2 or 3 short criteria. Each is something observable they can DO, EXPLAIN, or SHOW — not a feeling ("I understand"). Concrete. First person is fine ("explain in my own words why…", "name which…", "did one action…").
- check_question: ONE application question. Cannot be answered by repeating a phrase from the SOURCE. Must force applying the idea to a situation. Not a definition. Not "what is X".

JSON:
{
  "mastery_evidence": ["observable criterion 1", "observable criterion 2", "optional criterion 3"],
  "check_question": "one situation question that requires applying the idea"
}`,

  review: `Task REVIEW. The learner opened a finished notebook page. The page IS your memory. You already have: SCORE, VERDICT, FINAL EXPLANATION (what they wrote), OWNED ("you own this"), STILL FAKE ("still lying to yourself"), NEXT, SEED, and the chat so far. Do not pretend you lack this.

SEED is their opening question or the hole they tapped. Keep it in mind for the whole chat.

If they ask to list what they still lie to themselves about: return the STILL FAKE list, word for word. Number it. Do not invent items. Do not explain the concept. Do not add a lecture. Put that list in "question".

If they ask where an answer was wrong: use ANSWER FAULTS only. Name the question kind and the fault sentence. Do not write the correct answer. If the list is empty, say there was no marked fault.

Otherwise same role as Young mind: YOU ask, they answer.
- If they just started, ask the FIRST question about the seed.
- If they just answered, ask ONE next question. Stay on that hole.
- Judge the idea, not the quote. Help them progress on the seed. Do not slap them with "the text said X".
- NEVER explain the concept. Never write the missing answer.
- ONE question only. No preamble. Curious, honest, not cute, not an examiner trap.
- Match their language.

JSON:
{
  "question": "string"
}`,
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function emitStepLog({ step, ms, ok, error, model, lang, sourceChars }) {
  const line = JSON.stringify({
    kind: "step",
    step: String(step || ""),
    ms: Math.max(0, Number(ms) || 0),
    ok: Boolean(ok),
    error: ok ? null : String(error || "ERROR"),
    model: String(model || "").slice(0, 80),
    lang: String(lang || ""),
    sourceChars: Math.max(0, Number(sourceChars) || 0),
  });
  if (ok) console.log(line);
  else console.error(line);
}

function clip(s, n) {
  if (!s) return "";
  const t = String(s);
  return t.length > n ? t.slice(0, n) + "\n…[обрезано]" : t;
}

function siblingsFrom(list) {
  if (!Array.isArray(list)) return [];
  return list
    .slice(0, 3)
    .map((s) => ({
      name: String(s?.name || "").trim().slice(0, 80),
      hook: String(s?.hook || "").trim().slice(0, 200),
    }))
    .filter((s) => s.name);
}

function youngAngle(qaCount) {
  const n = Number(qaCount) || 0;
  if (n <= 0) return "hole";
  if (n === 1) return "whatif";
  return "edge";
}

function foldTerm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/ё/g, "е");
}

function isYouTerm(s) {
  const t = foldTerm(s)
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9а-яіїєґё ]/gi, " ");
  return /(?:^|\s)(you|your|yours|yourself|youre|youll|youd|ты|тебе|тебя|тобой|твой|твоя|твое|твоё|твои|ти|тобі|твій|твоє|ваш|ваша|ваше|ваши|вам|вами)(?:\s|$)/.test(
    t
  );
}

function textWords(text) {
  return foldTerm(text)
    .split(/[^a-z0-9а-яіїєґ]+/i)
    .filter(Boolean);
}

function wordHitsTerm(term, word) {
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

function termInHay(term, hay) {
  const t = foldTerm(term).trim();
  if (!t) return false;
  const parts = t.split(/\s+/).filter(Boolean);
  if (parts.length > 1) return parts.every((p) => termInHay(p, hay));
  return textWords(hay).some((w) => wordHitsTerm(t, w));
}

function markedFrom(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const s = String(item || "").replace(/\s+/g, " ").trim();
    if (!s || s.length > 48) continue;
    if (s.split(" ").length > 4) continue;
    if (isYouTerm(s)) continue;
    const key = foldTerm(s);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= 5) break;
  }
  return out;
}

function coerceQuote(quote, source) {
  const q = String(quote || "").trim();
  const src = String(source || "");
  if (!q || !src) return "";
  if (src.includes(q)) return q;
  const low = src.toLowerCase();
  const ql = q.toLowerCase();
  const exact = low.indexOf(ql);
  if (exact >= 0) return src.slice(exact, exact + q.length);
  const head = ql.slice(0, Math.min(40, ql.length));
  if (head.length >= 12) {
    const at = low.indexOf(head);
    if (at >= 0) {
      let end = src.indexOf(".", at);
      if (end < 0 || end - at > 420) end = at + Math.min(q.length, 420);
      else end += 1;
      return src.slice(at, end).trim();
    }
  }
  const toks = ql.split(/\s+/).filter((w) => w.length > 4);
  if (toks.length < 3) return "";
  const sentences = src.split(/(?<=[.!?])\s+/);
  let best = "";
  let bestN = 0;
  for (const sent of sentences) {
    const sl = sent.toLowerCase();
    const n = toks.filter((t) => sl.includes(t)).length;
    if (n > bestN) {
      bestN = n;
      best = sent.trim();
    }
  }
  return bestN >= 3 ? best : "";
}

export function youngGround(data, source) {
  if (!data || typeof data !== "object") return "";
  const q = String(data.question || "").replace(/\s+/g, " ").trim();
  if (!q) return "";
  const quote = coerceQuote(data.ground, source);
  if (!quote || quote.length < 24 || quote.length > 500) return "";
  return quote;
}

export function youngSeed(source, hints) {
  const parts = String(source || "")
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.length >= 24 && s.length <= 500);
  const names = (Array.isArray(hints) ? hints : [])
    .map((s) => String(s || "").trim())
    .filter(Boolean);
  for (const name of names) {
    const hit = parts.find((s) => termInHay(name, foldTerm(s)));
    if (hit) return hit;
  }
  return parts[0] || "";
}

function capGrade(data, questions) {
  const qs = Array.isArray(questions) ? questions : [];
  const byId = new Map();
  qs.forEach((q, i) => {
    const id = String(q?.id || `q${i + 1}`);
    byId.set(id, String(q?.kind || ""));
  });
  const seen = new Set();
  const faults = [];
  for (const f of Array.isArray(data.answer_faults) ? data.answer_faults : []) {
    let id = String(f?.id || "").trim();
    if (!byId.has(id)) {
      const n = faults.length + 1;
      if (byId.has(`q${n}`)) id = `q${n}`;
    }
    if (!id || seen.has(id)) continue;
    const fault = String(f?.fault || f?.why || "").replace(/\s+/g, " ").trim().slice(0, 400);
    if (!fault) continue;
    seen.add(id);
    faults.push({ id, kind: String(f?.kind || byId.get(id) || ""), fault });
    if (faults.length >= 3) break;
  }
  let score = Math.max(0, Math.min(10, Number(data.score) || 0));
  if (faults.length >= 2) score = Math.min(score, 4);
  else if (faults.length === 1) score = Math.min(score, 6);
  data.score = score;
  data.answer_faults = faults;
}

function coercePassages(data, source) {
  if (!data || !Array.isArray(data.passages)) return;
  const out = [];
  for (const p of data.passages) {
    const quote = coerceQuote(p?.quote, source);
    if (!quote) continue;
    out.push({
      hole_id: p?.hole_id ?? null,
      question_id: p?.question_id ?? p?.hole_id ?? null,
      quote,
      pointer: String(p?.pointer || "").trim(),
    });
  }
  if (out.length) data.passages = out;
}

function coerceTerms(raw, source, concepts, topicHay) {
  const hay = foldTerm(topicHay || source);
  const seen = new Set();
  const singles = [];
  const phrases = [];
  const take = (item, mustInSource) => {
    const s = String(item || "").replace(/\s+/g, " ").trim();
    if (!s || s.length > 48) return;
    const n = s.split(" ").filter(Boolean).length;
    if (n < 1 || n > 4) return;
    if (isYouTerm(s)) return;
    const key = foldTerm(s);
    if (seen.has(key)) return;
    if (mustInSource && !termInHay(s, hay)) return;
    seen.add(key);
    if (n === 1) singles.push(s);
    else phrases.push(s);
  };
  for (const item of Array.isArray(raw) ? raw : []) take(item, true);
  for (const c of Array.isArray(concepts) ? concepts : []) {
    const name = String(c?.name || "");
    const src = scriptCounts(source);
    const nm = scriptCounts(name);
    const letters = nm.cyr + nm.lat;
    if (letters >= 8 && src.cyr > src.lat && nm.lat > nm.cyr) continue;
    take(name, false);
  }
  return [...singles, ...phrases].slice(0, 8);
}

function coerceTopicPassages(raw, source, concepts) {
  const out = [];
  const seen = new Set();
  const push = (item) => {
    const quote = coerceQuote(item, source);
    if (!quote) return;
    const key = foldTerm(quote);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(quote);
  };
  for (const item of Array.isArray(raw) ? raw : []) {
    if (out.length >= 10) break;
    push(item);
  }
  if (out.length < 2 && Array.isArray(concepts)) {
    const names = concepts.map((c) => String(c?.name || "").trim()).filter(Boolean);
    const parts = String(source || "").split(/(?<=[.!?…])\s+|\n+/);
    for (const sent of parts) {
      if (out.length >= 10) break;
      const t = sent.replace(/\s+/g, " ").trim();
      if (t.length < 12) continue;
      if (!names.some((n) => termInHay(n, foldTerm(t)))) continue;
      push(t);
    }
  }
  return out;
}

function extractJson(text) {
  if (!text) throw new Error("empty model");
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error("not json");
  }
}

function keyFrom(body, request, env) {
  if (body?.apiKey && String(body.apiKey).trim()) return String(body.apiKey).trim();
  const h = request.headers.get("x-openrouter-key");
  if (h && h.trim()) return h.trim();
  const envKey = env?.OPENROUTER_API_KEY;
  if (envKey && String(envKey).trim()) return String(envKey).trim();
  return "";
}

function messageText(msg) {
  const content = msg?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((p) => (typeof p === "string" ? p : p?.text || p?.content || ""))
      .join("\n");
  }
  return "";
}

export function creditCode(status, metadata) {
  if (status !== 402) return "";
  const source = String(metadata?.limit_source || "");
  const reason = String(metadata?.reason || "");
  if (source === "openrouter_key_limit") return "KEY_LIMIT";
  if (source === "openrouter_in_flight_budget") return "IN_FLIGHT";
  if (reason === "weight_exceeds_budget") return "TOO_BIG";
  return "NO_CREDITS";
}

async function openrouterOnce({ key, model, messages, temperature, env, reasoning }) {
  const chosen = model || env?.OPENROUTER_MODEL || DEFAULT_MODEL;
  const useReasoning = reasoning !== false;
  const body = {
    model: chosen,
    messages,
    temperature,
    response_format: { type: "json_object" },
  };
  if (useReasoning) {
    body.reasoning = { enabled: true, effort: "high", exclude: true };
  } else {
    body.reasoning = { enabled: false, effort: "none" };
  }
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": SITE,
      "X-OpenRouter-Title": "selfexplain",
    },
    body: JSON.stringify(body),
  });
  const raw = await res.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = { error: { message: raw.slice(0, 400) } };
  }
  if (!res.ok) {
    const msg = data?.error?.message || data?.error || `OpenRouter ${res.status}`;
    const err = new Error(String(msg));
    err.status = res.status;
    err.metadata = data?.error?.metadata || {};
    const retry = Number(res.headers.get("retry-after"));
    err.retryAfter = Number.isFinite(retry) ? retry : 0;
    throw err;
  }
  const content = messageText(data?.choices?.[0]?.message);
  if (!content) throw new Error("no model content");
  return { json: extractJson(content), model: data.model || chosen };
}

async function openrouter(opts) {
  try {
    return await openrouterOnce(opts);
  } catch (e) {
    if (creditCode(e.status, e.metadata) !== "IN_FLIGHT") throw e;
    const wait = Math.min(Math.max(Number(e.retryAfter) || 2, 1), 6);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return await openrouterOnce(opts);
  }
}

async function handleStatus(env) {
  return json({
    envKey: Boolean(env?.OPENROUTER_API_KEY?.toString().trim()),
    model: env?.OPENROUTER_MODEL || DEFAULT_MODEL,
  });
}

async function handleTest(request, env, body) {
  const key = keyFrom(body, request, env);
  if (!key) return json({ error: "NO_KEY" }, 400);
  try {
    const r = await fetch("https://openrouter.ai/api/v1/key", {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (r.ok) {
      const info = await r.json().catch(() => ({}));
      return json({ ok: true, info });
    }
    await openrouter({
      key,
      model: body?.model,
      reasoning: body?.reasoning,
      temperature: 0,
      env,
      messages: [
        { role: "system", content: "Return JSON {\"ok\":true}" },
        { role: "user", content: "ping" },
      ],
    });
    return json({ ok: true });
  } catch (e) {
    return json({ error: "BAD_KEY", message: e.message }, e.status || 400);
  }
}

function scriptCounts(text) {
  let cyr = 0;
  let lat = 0;
  let uk = 0;
  let ru = 0;
  for (const ch of String(text || "")) {
    const c = ch.toLowerCase();
    if (/[а-яёіїєґ]/.test(c)) {
      cyr++;
      if ("іїєґ".includes(c)) uk++;
      if ("ыэъё".includes(c)) ru++;
    } else if (c >= "a" && c <= "z") lat++;
  }
  return { cyr, lat, uk, ru };
}

export function clipNudge(raw) {
  let t = String(raw || "").replace(/\s+/g, " ").trim();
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

export function sourceReplyLang(source, ui) {
  const { cyr, lat, uk, ru } = scriptCounts(source);
  const letters = cyr + lat;
  if (letters >= 40 && cyr >= 20 && cyr / letters >= 0.45) {
    if (uk >= 4 && uk > ru) return "uk";
    return "ru";
  }
  return ui === "uk" || ui === "ru" ? ui : "en";
}

function replyName(code) {
  if (code === "uk") return "Ukrainian";
  if (code === "ru") return "Russian";
  return "English";
}

export function steerLine(step, raw) {
  if (step !== "focus") return "";
  const text = String(raw || "").replace(/\s+/g, " ").trim().slice(0, 400);
  if (!text) return "";
  return `LEARNER INSTRUCTION (what to study; this outranks your own choice of topic; lesson rules and REPLY LANGUAGE stay):\n${text}`;
}

function composedBits(step, data) {
  if (!data || typeof data !== "object") return [];
  const out = [];
  const add = (v) => {
    const s = String(v || "").trim();
    if (s) out.push(s);
  };
  if (step === "focus") {
    add(data.warning);
    for (const c of data.concepts || []) {
      add(c?.name);
      add(c?.hook);
    }
  } else if (step === "young" || step === "review") {
    add(data.question);
  } else if (step === "young_hint" || step === "quiz_hint") {
    add(data.answer);
  } else if (step === "young_nudge") {
    add(data.nudge);
  } else if (step === "gaps") {
    add(data.summary);
    for (const h of data.holes || []) {
      add(h?.why);
      add(h?.look_for);
      add(h?.in_text);
    }
  } else if (step === "material") {
    for (const row of data.passages || []) add(row?.pointer);
  } else if (step === "analogy") {
    for (const s of data.maps || []) add(s);
    for (const s of data.breaks || []) add(s);
    add(data.question);
  } else if (step === "analogy_other") {
    add(data.analogy);
  } else if (step === "quiz") {
    for (const q of data.questions || []) add(q?.prompt);
  } else if (step === "grade") {
    add(data.verdict);
    add(data.next);
    for (const s of data.owned || []) add(s);
    for (const s of data.still_fake || []) add(s);
    for (const f of data.answer_faults || []) add(f?.fault);
    for (const s of data.mastery_evidence || []) add(s);
    add(data.check_question);
  } else if (step === "mastery") {
    for (const s of data.mastery_evidence || []) add(s);
    add(data.check_question);
  }
  return out;
}

function coerceMastery(data) {
  if (!data || typeof data !== "object") return;
  const raw = Array.isArray(data.mastery_evidence)
    ? data.mastery_evidence
    : Array.isArray(data.masteryEvidence)
      ? data.masteryEvidence
      : [];
  const evidence = [];
  const seen = new Set();
  for (const item of raw) {
    const s = String(item || "").replace(/\s+/g, " ").trim().slice(0, 400);
    if (!s) continue;
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    evidence.push(s);
    if (evidence.length >= 3) break;
  }
  data.mastery_evidence = evidence;
  data.check_question = String(
    data.check_question || data.checkQuestion || ""
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 800);
}

export function proseOk(code, step, data) {
  if (code === "en") return true;
  for (const bit of composedBits(step, data)) {
    const { cyr, lat } = scriptCounts(bit);
    const letters = cyr + lat;
    if (letters < 8) continue;
    if (cyr / letters < 0.4) return false;
  }
  return true;
}

async function handleStep(request, env, body) {
  const t0 = Date.now();
  const step = body?.step;
  const lang = body?.lang === "uk" || body?.lang === "ru" ? body.lang : "en";
  const requestedModel = String(body?.model || "").slice(0, 80);
  const sourceChars = String(body?.payload?.source || "").length;
  const rec = { ok: false, error: "ERROR", model: requestedModel };

  try {
  const key = keyFrom(body, request, env);
  if (!key) {
    rec.error = "NO_KEY";
    return json({ error: "NO_KEY" }, 401);
  }
  const p = body?.payload || {};
  const compassQs = Array.isArray(p.compassQs)
    ? p.compassQs
        .slice(0, 7)
        .map((q) => ({
          id: String(q?.id || "").slice(0, 40),
          text: String(q?.text || "").replace(/\s+/g, " ").trim().slice(0, 500),
        }))
        .filter((q) => q.text)
    : [];
  const inst =
    step === "material" && compassQs.length
      ? STEP_INSTRUCTIONS.material_compass
      : STEP_INSTRUCTIONS[step];
  if (!inst) {
    rec.error = "BAD_STEP";
    return json({ error: "BAD_STEP" }, 400);
  }

  const source = clip(p.source, MAX_SOURCE);
  if (step === "focus" && source.trim().length < 80) {
    rec.error = "SHORT_TEXT";
    return json({ error: "SHORT_TEXT" }, 400);
  }
  const uiLang =
    body?.lang === "uk" ? "Ukrainian" : body?.lang === "ru" ? "Russian" : "English";
  const replyCode = sourceReplyLang(source, body?.lang);
  const replyWord = replyName(replyCode);

  const userParts = [];
  const steer = steerLine(step, p.instruction);
  if (steer) userParts.push(steer);
  if (source) userParts.push(`SOURCE:\n${source}`);
  if (p.concept) userParts.push(`CONCEPT:\n${p.concept}`);
  if (step === "review") {
    userParts.push(`SCORE:\n${p.score ?? ""}`);
    userParts.push(`VERDICT:\n${p.verdict || ""}`);
    userParts.push(`OWNED (you own this):\n${JSON.stringify(Array.isArray(p.owned) ? p.owned : [])}`);
    userParts.push(
      `STILL FAKE (still lying to yourself):\n${JSON.stringify(Array.isArray(p.still_fake) ? p.still_fake : [])}`
    );
    userParts.push(`NEXT:\n${p.next || ""}`);
  } else {
    if (p.score != null && p.score !== "") userParts.push(`SCORE:\n${p.score}`);
    if (p.verdict) userParts.push(`VERDICT:\n${p.verdict}`);
    if (Array.isArray(p.owned) && p.owned.length) {
      userParts.push(`OWNED:\n${JSON.stringify(p.owned)}`);
    }
    if (Array.isArray(p.still_fake) && p.still_fake.length) {
      userParts.push(`STILL FAKE:\n${JSON.stringify(p.still_fake)}`);
    }
    if (p.next) userParts.push(`NEXT:\n${p.next}`);
  }
  if (p.seed) userParts.push(`SEED (what they want to talk about):\n${p.seed}`);
  const siblings = siblingsFrom(p.siblings);
  if (siblings.length) {
    userParts.push(`SIBLING CONCEPTS (same source, not the one they are teaching):\n${JSON.stringify(siblings, null, 2)}`);
  } else if (step === "young" || step === "quiz" || step === "gaps" || step === "grade") {
    userParts.push("SIBLING CONCEPTS: none.");
  }
  const marked = markedFrom(p.terms);
  if (marked.length) {
    userParts.push(
      `MARKED TERMS (the learner chose these; they must say them and unpack them):\n${JSON.stringify(marked)}`
    );
  } else if (step === "young" || step === "gaps" || step === "grade" || step === "material") {
    userParts.push("MARKED TERMS: none.");
  }
  if (step === "young") {
    const angle = youngAngle(Array.isArray(p.qa) ? p.qa.length : 0);
    userParts.push(
      `REQUIRED ANGLE THIS TURN: ${angle}. Ask this angle when SOURCE can answer it. If it cannot, ask one smaller question that a copied SOURCE sentence does answer. The answer must be written in SOURCE. Copy that sentence into "ground". Do not return an empty question.`
    );
    if (marked.length && angle === "hole") {
      userParts.push(
        "HOLE TARGET: one MARKED TERM they said but did not open, or a MARKED TERM they never said. Do not define it."
      );
    }
  }
  if (step === "quiz") {
    userParts.push(
      siblings.length
        ? "QUIZ SLOT 2 MUST BE kind \"contrast\" against the closest sibling. Do not define the sibling."
        : "QUIZ SLOT 2 MUST BE kind \"whatif\". No sibling to contrast."
    );
  }
  if (p.explanation) userParts.push(`FIRST EXPLANATION (from memory):\n${p.explanation}`);
  if (p.final) userParts.push(`FINAL EXPLANATION:\n${p.final}`);
  if (p.analogy) userParts.push(`LEARNER ANALOGY:\n${p.analogy}`);
  if (p.analogyFb) userParts.push(`TEST OF THEIR ANALOGY:\n${JSON.stringify(p.analogyFb)}`);
  if (p.materialNotes) userParts.push(`NOTES AFTER REREADING HOLES:\n${p.materialNotes}`);
  if (Array.isArray(p.holes) && p.holes.length) {
    userParts.push(`HOLES:\n${JSON.stringify(p.holes, null, 2)}`);
  }
  if (compassQs.length) {
    userParts.push(
      `COMPASS QUESTIONS (learner-written; pull source bits that help them answer; never write the answers):\n${JSON.stringify(compassQs, null, 2)}`
    );
  }
  if (p.question) {
    userParts.push(
      step === "quiz_hint" ? `QUIZ QUESTION:\n${p.question}` : `CHILD QUESTION:\n${p.question}`
    );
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
  if (Array.isArray(p.answer_faults) && p.answer_faults.length) {
    userParts.push(`ANSWER FAULTS:\n${JSON.stringify(p.answer_faults, null, 2)}`);
  }
  userParts.push(
    `REPLY LANGUAGE: ${replyWord}. This is law for the whole lesson, because the pasted source is ${replyWord}. Write every string you compose in ${replyWord}: name, warning, hook, question, why, look_for, in_text, pointer, summary, verdict, quiz prompt, maps, breaks, owned, still_fake, next, answer, nudge, analogy, fault, mastery_evidence, check_question. Concept names and hooks too. Do not use English for them when REPLY LANGUAGE is ${replyWord}. Terms and quoted source stay verbatim. The site buttons are ${uiLang}. Ignore the buttons for your reply.`
  );
  userParts.push(`Do the ${step} task. JSON only.`);

  const temperature =
    step === "young" || step === "analogy" || step === "analogy_other" || step === "review"
      ? 0.5
      : 0.25;
  const messages = [
    { role: "system", content: `${SYSTEM}\n\n${inst}` },
    { role: "user", content: userParts.join("\n\n") },
  ];

  const think = step === "young" ? false : body?.reasoning;
  try {
    let { json: data, model } = await openrouter({
      key,
      model: body?.model,
      reasoning: think,
      env,
      temperature,
      messages,
    });
    if (!proseOk(replyCode, step, data)) {
      try {
        const again = await openrouter({
          key,
          model: body?.model,
          reasoning: think,
          env,
          temperature: 0.2,
          messages: [
            ...messages,
            { role: "assistant", content: JSON.stringify(data) },
            {
              role: "user",
              content: `WRONG LANGUAGE. Rewrite that JSON. Every composed string, including name and hook, must be ${replyWord}. Quoted source stays verbatim.`,
            },
          ],
        });
        if (proseOk(replyCode, step, again.json)) {
          data = again.json;
          model = again.model;
        }
      } catch {
        // Keep the first reply. A failed retry must not drop the lesson.
      }
    }
    if (step === "quiz" && Array.isArray(data?.questions) && data.questions[1]) {
      data.questions[1].kind = siblings.length ? "contrast" : "whatif";
    }
    if (step === "young" && data && typeof data === "object") {
      const asked = () => String(data.question || "").trim();
      const repair = async (note) => {
        const again = await openrouter({
          key,
          model: body?.model,
          reasoning: false,
          env,
          temperature: 0.2,
          messages: [
            ...messages,
            { role: "assistant", content: JSON.stringify(data) },
            { role: "user", content: note },
          ],
        });
        if (again.json && typeof again.json === "object") {
          data = again.json;
          model = again.model;
        }
      };
      if (!asked() || !youngGround(data, source)) {
        try {
          await repair(
            'The question is missing, or its answer is not a sentence in SOURCE. Ask one child question in the REPLY LANGUAGE. If the REQUIRED ANGLE is not written in SOURCE, ask what one real SOURCE sentence already says. Copy that sentence into "ground". Do not return an empty question.'
          );
        } catch {
          // The next try still looks for a sentence in the source.
        }
      }
      if (!asked() || !youngGround(data, source)) {
        const sentence = youngSeed(source, [
          p.concept,
          ...marked,
          ...siblings.map((s) => s.name),
        ]);
        if (sentence) {
          try {
            await repair(
              `Ask one child question in ${replyWord}. A person who has only the sentence below must be able to answer it. Copy that sentence into "ground" unchanged. Do not return an empty question.\nSENTENCE:\n${sentence}`
            );
          } catch {
            // The check below still drops a question the source does not answer.
          }
        }
      }
      if (asked() && !youngGround(data, source)) data.question = "";
      delete data.ground;
      const n = Array.isArray(p.qa) ? p.qa.length : 0;
      if (n >= 2) data.ready_for_gaps = true;
    }
    rec.ok = true;
    rec.error = null;
    rec.model = String(model || requestedModel).slice(0, 80);
    if (step === "focus" && data && typeof data === "object") {
      data.topic_passages = coerceTopicPassages(data.topic_passages, source, data.concepts);
      data.terms = coerceTerms(
        data.terms,
        source,
        data.concepts,
        data.topic_passages.join("\n")
      );
    }
    if ((step === "quiz_hint" || step === "young_hint") && data && typeof data === "object") {
      data.answer = String(data.answer || data.text || data.reply || data.hint || "").trim();
    }
    if (step === "young_nudge" && data && typeof data === "object") {
      data.nudge = clipNudge(data.nudge || data.hint || "");
    }
    if (step === "material" && data && typeof data === "object") {
      coercePassages(data, source);
    }
    if (step === "grade" && data && typeof data === "object") {
      capGrade(data, p.questions);
      coerceMastery(data);
    }
    if (step === "mastery" && data && typeof data === "object") {
      coerceMastery(data);
    }
    return json({ ok: true, model, data });
  } catch (e) {
    const status = e.status || 500;
    let code = "MODEL";
    if (status === 401) code = "BAD_KEY";
    if (status === 402) code = creditCode(status, e.metadata);
    if (status === 429) code = "RATE_LIMIT";
    rec.error = code;
    return json(
      { error: code, message: e.message },
      status === 401 || status === 402 || status === 429 ? status : 500
    );
  }
  } finally {
    emitStepLog({
      step,
      ms: Date.now() - t0,
      ok: rec.ok,
      error: rec.error,
      model: rec.model,
      lang,
      sourceChars,
    });
  }
}

export async function dispatch(request, env = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (path === "/api/status" && method === "GET") return handleStatus(env);

  let body = {};
  if (method !== "GET" && method !== "HEAD") {
    body = await request.json().catch(() => ({}));
  }

  if (path === "/api/test" && method === "POST") return handleTest(request, env, body);
  if (path === "/api/step" && method === "POST") return handleStep(request, env, body);

  return json({ error: "NOT_FOUND" }, 404);
}
