export type StarLevel = 0 | 1 | 2;

export function starLevel(v: unknown): StarLevel {
  const n = v === true ? 1 : Number(v);
  return n === 2 ? 2 : n === 1 ? 1 : 0;
}

export function nextStar(v: unknown): StarLevel {
  const n = starLevel(v);
  return n === 0 ? 1 : n === 1 ? 2 : 0;
}
