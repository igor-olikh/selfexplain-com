import dotenv from "dotenv";
import { dispatch } from "../api/feynman.mjs";

dotenv.config();

// Same English demo as src/demo.ts
const SOURCE = `Compound interest is when the return itself starts to earn a return.

Simple interest counts profit only on the original sum. You put in 100, the rate is 10% a year — every year you get 10. After ten years you have 200.

Compound interest adds the profit to the base each period. In year one you also get +10, and the base becomes 110. In year two, 10% is counted on 110, which is 11, and the base is 121. Then 133.1. And so on. The formula: end = start × (1 + rate) ^ number of periods.

Why the growth speeds up: each new piece of profit becomes a worker of its own. It is a snowball not because of magic, but because the base keeps getting larger. The more often it compounds (year, month, day), the slightly higher the total for the same nominal rate — because profit starts working earlier.

The other side is debt. A credit card with compound interest is the same machine running against you: unpaid interest joins the debt, and interest is charged on that too.

Two practical facts. First: time beats a heroic deposit at the end. Ten years with a small start often beats a large deposit over two years, because the exponent in the formula is the years. Second: a small gap in rates (8% versus 10%) looks tiny, and on a long stretch it is huge, because it is raised to a power, not added.

A common mistake: treating “percent a year” as a linear add-on. 10% a year for ten years is not +100%. It is almost +160% if the interest is compound and it compounds once a year.`;

const TRAPS = [
  /where (would|does) (this|your|the) idea break/i,
  /where does .+ stop helping/i,
  /if you have no time/i,
  /every hour you are awake/i,
  /sick or exhausted/i,
  /none of those hours/i,
  /if every hour/i,
];

const EXPLAIN = [
  "Compound interest is when profit itself starts to earn profit. The base grows each period. Simple interest does not do that.",
  "If you take the profit out every year, the base stays the same, so it stops compounding.",
  "Simple interest pays only on the start. Compound interest pays on the start plus past profit. Debt uses the same machine against you.",
];

const fails = [];

function fail(msg) {
  fails.push(msg);
  console.error(`FAIL  ${msg}`);
}

function ok(msg) {
  console.log(`ok    ${msg}`);
}

function trapIn(text) {
  const s = String(text || "");
  return TRAPS.find((re) => re.test(s));
}

function looksLikeLecture(text) {
  const s = String(text || "").trim();
  if (s.length > 400) return "too long";
  if (!s.includes("?")) return "not a question";
  if (/\b(let me explain|the answer is|here is how)\b/i.test(s)) return "explains";
  return null;
}

function foldTerm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/ё/g, "е");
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

function tokens(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9а-яёіїєґ ]/gi, " ")
    .split(/\s+/)
    .filter((w) => w.length > 4);
}

function mentions(question, names) {
  const q = String(question || "").toLowerCase();
  return names.some((n) => {
    const name = String(n || "").toLowerCase();
    if (name && q.includes(name)) return true;
    return tokens(n).some((w) => q.includes(w));
  });
}

async function step(name, payload) {
  const key = process.env.OPENROUTER_API_KEY || "";
  const res = await dispatch(
    new Request("http://local/api/step", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        step: name,
        payload,
        lang: "en",
        apiKey: key,
        model: process.env.OPENROUTER_MODEL || "deepseek/deepseek-v4.1-flash",
        reasoning: false,
      }),
    }),
    process.env
  );
  const body = await res.json();
  if (!body?.ok) {
    throw new Error(`${name}: ${body?.error || res.status} ${body?.message || ""}`.trim());
  }
  return body.data;
}

async function main() {
  if (!String(process.env.OPENROUTER_API_KEY || "").trim()) {
    console.error("Need OPENROUTER_API_KEY in .env");
    process.exit(2);
  }

  console.log("walk  demo: compound interest\n");

  const focus = await step("focus", { source: SOURCE });
  const concepts = Array.isArray(focus.concepts) ? focus.concepts : [];
  if (concepts.length < 1) fail("focus returned no concepts");
  const picked =
    concepts.find((c) => /compound|interest|percent/i.test(`${c.name} ${c.hook}`)) || concepts[0];
  if (!picked) {
    console.error("FAIL  no concept to teach");
    process.exit(1);
  }
  const siblings = concepts.filter((c) => c.id !== picked.id).map((c) => c.name);
  ok(`focus  pick “${picked.name}”  siblings: ${siblings.join(", ") || "none"}`);

  const terms = Array.isArray(focus.terms) ? focus.terms.map(String).filter(Boolean) : [];
  if (terms.length < 1) fail("focus returned no terms");
  ok(`focus  terms ${terms.join(", ") || "none"}`);
  const hayExplain = foldTerm(EXPLAIN.join("\n"));
  let pickedTerms = terms.filter((t) => termInHay(t, hayExplain)).slice(0, 3);
  if (!pickedTerms.length) pickedTerms = [terms[0]];

  const base = {
    source: SOURCE,
    concept: picked.name,
    siblings: concepts.filter((c) => c.id !== picked.id).map((c) => ({ name: c.name, hook: c.hook })),
    terms: pickedTerms,
  };

  const questions = [];
  const qa = [];
  for (let i = 0; i < 3; i++) {
    const data = await step("young", { ...base, explanation: EXPLAIN[0], qa });
    const q = String(data?.question || "").trim();
    questions.push(q);
    const lecture = looksLikeLecture(q);
    if (lecture) fail(`young Q${i + 1} ${lecture}: ${q.slice(0, 120)}`);
    const trap = trapIn(q);
    if (trap) fail(`young Q${i + 1} trap (${trap}): ${q}`);
    if (i === 0 && pickedTerms.length && !mentions(q, pickedTerms)) {
      fail(`young Q1 did not touch a marked term (${pickedTerms.join(", ")}): ${q}`);
    }
    if (i === 2 && siblings.length && !mentions(q, siblings)) {
      fail(`young Q3 did not touch a neighbor (${siblings.join(", ")}): ${q}`);
    }
    ok(`young Q${i + 1}  ${q.slice(0, 140)}`);
    qa.push({ q, a: EXPLAIN[i] || EXPLAIN[0] });
    if (i === 2 && data?.ready_for_gaps !== true) {
      fail("young Q3 should set ready_for_gaps true");
    }
  }

  const gaps = await step("gaps", { ...base, explanation: EXPLAIN[0], qa });
  if (!Array.isArray(gaps.holes)) fail("gaps missing holes array");
  ok(`gaps   holes ${gaps.holes.length}  ${String(gaps.summary || "").slice(0, 80)}`);

  const material = await step("material", {
    ...base,
    explanation: EXPLAIN[0],
    holes: gaps.holes || [],
  });
  const passages = Array.isArray(material.passages) ? material.passages : [];
  if (!passages.length) fail("material returned no passages");
  for (const p of passages) {
    const quote = String(p.quote || "").trim();
    if (quote.length < 8) fail("material quote too short");
    if (!SOURCE.includes(quote.slice(0, 40))) fail(`material quote not from source: ${quote.slice(0, 80)}`);
  }
  ok(`material ${passages.length} quotes`);

  const analogyText = "It is like a snowball: each turn the ball is bigger, so more snow sticks.";
  const analogy = await step("analogy", {
    ...base,
    explanation: EXPLAIN[0],
    materialNotes: "The base grows because past profit joins it.",
    analogy: analogyText,
  });
  if (typeof analogy.usable !== "boolean") fail("analogy missing usable");
  if (trapIn(analogy.question)) fail(`analogy follow-up is a trap: ${analogy.question}`);
  ok(`analogy usable=${analogy.usable}`);

  const finalText =
    "Compound interest is profit on profit. Simple interest is only on the start. Time multiplies it. Debt is the same machine in reverse.";
  const quiz = await step("quiz", {
    ...base,
    explanation: EXPLAIN[0],
    final: finalText,
    analogy: analogyText,
    materialNotes: "The base grows because past profit joins it.",
  });
  const qs = Array.isArray(quiz.questions) ? quiz.questions.slice(0, 3) : [];
  if (qs.length !== 3) fail(`quiz expected 3 questions, got ${qs.length}`);
  if (qs[0]?.kind !== "why") fail(`quiz Q1 kind ${qs[0]?.kind}, want why`);
  if (siblings.length) {
    if (qs[1]?.kind !== "contrast") fail(`quiz Q2 kind ${qs[1]?.kind}, want contrast`);
  } else if (qs[1]?.kind !== "whatif") {
    fail(`quiz Q2 kind ${qs[1]?.kind}, want whatif`);
  }
  if (qs[2]?.kind !== "teach") fail(`quiz Q3 kind ${qs[2]?.kind}, want teach`);
  ok(`quiz   ${qs.map((q) => q.kind).join(", ")}`);

  const quizHint = await step("quiz_hint", {
    ...base,
    explanation: EXPLAIN[0],
    final: finalText,
    question: qs[0].prompt,
  });
  if (!String(quizHint.answer || "").trim()) fail("quiz_hint returned empty answer");
  ok(`quiz_hint  ${String(quizHint.answer).slice(0, 80)}`);

  const grade = await step("grade", {
    ...base,
    explanation: EXPLAIN[0],
    final: finalText,
    analogy: analogyText,
    materialNotes: "The base grows because past profit joins it.",
    qa,
    questions: qs,
    answers: [
      "Because each bit of profit joins the base and then earns too.",
      siblings.length
        ? "Simple interest never pays on past profit. Compound does."
        : "If you skip a year of compounding the snowball stays smaller.",
      "Money earns money. Wait, and the pile grows faster.",
    ],
  });
  const score = Number(grade.score);
  if (!Number.isFinite(score) || score < 0 || score > 10) fail(`grade score ${grade.score}`);
  if (!String(grade.verdict || "").trim()) fail("grade missing verdict");
  const evidence = Array.isArray(grade.mastery_evidence)
    ? grade.mastery_evidence.map((x) => String(x || "").trim()).filter(Boolean)
    : [];
  if (evidence.length < 2 || evidence.length > 3) {
    fail(`grade mastery_evidence count ${evidence.length}, want 2–3`);
  }
  if (!String(grade.check_question || "").trim()) fail("grade missing check_question");
  ok(`grade  ${score}/10`);
  ok(`mastery  ${evidence.length} criteria + check`);

  const mastery = await step("mastery", {
    ...base,
    final: finalText,
  });
  const again = Array.isArray(mastery.mastery_evidence)
    ? mastery.mastery_evidence.map((x) => String(x || "").trim()).filter(Boolean)
    : [];
  if (again.length < 2 || again.length > 3) {
    fail(`mastery mastery_evidence count ${again.length}, want 2–3`);
  }
  if (!String(mastery.check_question || "").trim()) fail("mastery missing check_question");
  ok(`mastery step  ${again.length} criteria`);

  console.log("");
  if (fails.length) {
    console.error(`${fails.length} check(s) failed`);
    process.exit(1);
  }
  console.log("walk  pass");
}

main().catch((e) => {
  console.error(`FAIL  ${e.message || e}`);
  process.exit(1);
});
