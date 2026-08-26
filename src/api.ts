import { getKey, getModel } from "./storage";

async function parse(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Ошибка ${res.status}`);
  }
  return data;
}

export async function status() {
  const res = await fetch("/api/status");
  return parse(res);
}

export async function testKey(apiKey: string, model?: string) {
  const res = await fetch("/api/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey, model }),
  });
  return parse(res);
}

export async function step(name: string, payload: Record<string, unknown>) {
  const res = await fetch("/api/step", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      step: name,
      payload,
      apiKey: getKey(),
      model: getModel(),
    }),
  });
  const data = await parse(res);
  return data.data;
}
