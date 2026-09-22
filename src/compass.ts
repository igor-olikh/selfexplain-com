import type { Hole } from "./types";

export const COMPASS_CAP = 7;

export type CompassQ = {
  id: string;
  text: string;
  answered: boolean;
};

export function questionsFromHoles(holes: Hole[]): CompassQ[] {
  const out: CompassQ[] = [];
  for (const h of holes || []) {
    if (out.length >= COMPASS_CAP) break;
    const raw = String(h.look_for || h.why || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!raw) continue;
    const text = /[?？]$/.test(raw) ? raw : `${raw}?`;
    out.push({
      id: String(h.id || `cq${out.length + 1}`),
      text,
      answered: false,
    });
  }
  return out;
}

export function liveCompass(qs: CompassQ[]) {
  return (qs || [])
    .map((q) => ({ ...q, text: String(q.text || "").replace(/\s+/g, " ").trim() }))
    .filter((q) => q.text);
}

export function allCompassAnswered(qs: CompassQ[]) {
  const live = liveCompass(qs);
  return live.length >= 1 && live.every((q) => q.answered);
}
