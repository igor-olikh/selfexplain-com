import type { Page } from "./types";

function bullets(title: string, items?: string[]) {
  const list = (items || []).map((s) => String(s || "").trim()).filter(Boolean);
  if (!list.length) return "";
  return `### ${title}\n\n${list.map((x) => `- ${x}`).join("\n")}\n\n`;
}

function block(title: string, text?: string) {
  const t = String(text || "").trim();
  if (!t) return "";
  return `### ${title}\n\n${t}\n\n`;
}

export function notebookMarkdown(pages: Page[]) {
  const ordered = [...pages].sort(
    (a, b) => Number(Boolean(b.starred)) - Number(Boolean(a.starred)) || b.at - a.at
  );
  const when = new Date().toISOString();
  let out = `# SelfExplain notebook

This file is one learner's finished rounds from selfexplain.com.
Each \`##\` section is one notebook page. Read the field names below before the pages.

- **Concept** — the single idea of that round.
- **Starred** — the learner marked this page as a favorite.
- **Score** — 0 to 10, after the closed-book quiz at the end (Nail).
- **Verdict** — the examiner's short judgment.
- **You own this** — what the examiner thinks the learner actually understands.
- **Still lying to yourself** — what the examiner thinks the learner still fakes.
- **Wrong in an answer** — a serious mistake in one Nail quiz answer. The label is the question kind: why, contrast (not the neighbor), whatif, or teach. The sentence says what was wrong. It is not the correct answer.
- **Marked words** — words the learner chose on Focus and had to use.
- **Restudy** — one thing to study next, if any.
- **Source URL** — link, if the round started from YouTube, TikTok, or Instagram.
- **Source text** — the text the learner worked from (pasted text or pulled captions). Old pages may not have this.
- **Final explanation** — what the learner wrote at the end, in their own words.
- **Opening question** — the question that started the notebook chat, if any.
- **Notebook chat** — questions asked later on this page, and the learner's replies. "Question" is not the learner. "Learner answer" is the learner.

The three Nail quiz answers themselves are not stored. Only a marked fault, if there was one.

Pages: ${ordered.length}
Exported: ${when}

`;
  ordered.forEach((p, i) => {
    const date = new Date(p.at).toISOString();
    out += `## ${i + 1}. ${p.concept || "Untitled"}\n\n`;
    out += `- **When:** ${date}\n`;
    out += `- **Starred:** ${p.starred ? "yes" : "no"}\n`;
    out += `- **Score:** ${p.score ?? 0}/10\n\n`;
    out += block("Verdict", p.verdict);
    out += bullets("You own this", p.owned);
    out += bullets("Still lying to yourself", p.still_fake);
    const faults = (p.answer_faults || [])
      .map((f) => {
        const kind = String(f.kind || f.id || "").trim();
        const fault = String(f.fault || "").trim();
        return fault ? (kind ? `${kind}: ${fault}` : fault) : "";
      })
      .filter(Boolean);
    out += bullets("Wrong in an answer", faults);
    out += bullets("Marked words", p.terms);
    out += block("Restudy", p.next);
    out += block("Source URL", p.sourceUrl);
    out += block("Source text", p.source);
    out += block("Final explanation", p.final);
    out += block("Opening question", p.chatSeed || p.pendingQ);
    const chat = p.chat || [];
    if (chat.length) {
      out += `### Notebook chat\n\n`;
      chat.forEach((t, n) => {
        out += `#### Turn ${n + 1}\n\n`;
        out += `**Question:** ${String(t.q || "").trim()}\n\n`;
        out += `**Learner answer:** ${String(t.a || "").trim()}\n\n`;
      });
    }
    out += "\n";
  });
  return out;
}

export function downloadNotebook(pages: Page[]) {
  const body = notebookMarkdown(pages);
  const day = new Date().toISOString().slice(0, 10);
  const blob = new Blob([body], { type: "text/markdown;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `selfexplain-notebook-${day}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
}
