import type { Page } from "./types";

export type Band = "solid" | "mid" | "thin";

export type TopicLine = {
  id: string;
  name: string;
  score: number;
  first: number;
  rounds: number;
  band: Band;
};

export type LearnPicture = {
  topics: number;
  rounds: number;
  solid: TopicLine[];
  mid: TopicLine[];
  thin: TopicLine[];
  rose: TopicLine[];
};

export function scoreBand(score: number): Band {
  const n = Number(score);
  if (!Number.isFinite(n) || n < 5) return "thin";
  if (n < 8) return "mid";
  return "solid";
}

export function learnPicture(pages: Page[]): LearnPicture {
  const map = new Map<string, Page[]>();
  for (const p of pages) {
    const key = p.chain || p.id;
    const list = map.get(key);
    if (list) list.push(p);
    else map.set(key, [p]);
  }
  const lines: TopicLine[] = [];
  let rounds = 0;
  for (const list of map.values()) {
    const sorted = [...list].sort((a, b) => (a.at || 0) - (b.at || 0));
    const first = sorted[0];
    const latest = sorted[sorted.length - 1];
    rounds += sorted.length;
    const score = Number(latest.score) || 0;
    const firstScore = Number(first.score) || 0;
    lines.push({
      id: latest.id,
      name: String(latest.concept || "").trim() || "—",
      score,
      first: firstScore,
      rounds: sorted.length,
      band: scoreBand(score),
    });
  }
  const byScore = (a: TopicLine, b: TopicLine) =>
    b.score - a.score || a.name.localeCompare(b.name);
  return {
    topics: lines.length,
    rounds,
    solid: lines.filter((l) => l.band === "solid").sort(byScore),
    mid: lines.filter((l) => l.band === "mid").sort(byScore),
    thin: lines.filter((l) => l.band === "thin").sort(byScore),
    rose: lines
      .filter((l) => l.rounds > 1 && l.score > l.first)
      .sort((a, b) => b.score - b.first - (a.score - a.first) || b.score - a.score),
  };
}
