function decodeXml(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function xmlTexts(xml: string) {
  return [...xml.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)]
    .map((m) => decodeXml(m[1]).replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function notesBody(xml: string) {
  const shapes = xml.split(/<p:sp[\s>]/).slice(1);
  const lines: string[] = [];
  for (const shape of shapes) {
    if (!/type=["']body["']/.test(shape)) continue;
    lines.push(...xmlTexts(shape));
  }
  return lines;
}

async function unzip(buf: ArrayBuffer) {
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const out = new Map<string, string>();
  const dec = new TextDecoder();
  let o = 0;
  while (o + 30 <= bytes.length) {
    const sig = view.getUint32(o, true);
    if (sig !== 0x04034b50) break;
    const flags = view.getUint16(o + 6, true);
    const method = view.getUint16(o + 8, true);
    const compSize = view.getUint32(o + 18, true);
    const nameLen = view.getUint16(o + 26, true);
    const extraLen = view.getUint16(o + 28, true);
    const name = dec.decode(bytes.subarray(o + 30, o + 30 + nameLen)).replace(/\\/g, "/");
    const start = o + 30 + nameLen + extraLen;
    if (flags & 8 && !compSize) break;
    const slice = bytes.subarray(start, start + compSize);
    let raw: Uint8Array = slice;
    if (method === 8) {
      const stream = new Blob([slice]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      raw = new Uint8Array(await new Response(stream).arrayBuffer());
    } else if (method !== 0) {
      o = start + compSize;
      continue;
    }
    if (/\.xml$|\.rels$/.test(name)) out.set(name, dec.decode(raw));
    o = start + compSize;
  }
  return out;
}

function relTarget(relsXml: string, id: string, base: string) {
  const re = new RegExp(
    `<Relationship\\b[^>]*Id="${id}"[^>]*Target="([^"]+)"|<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${id}"`,
    "i"
  );
  const m = relsXml.match(re);
  const target = (m?.[1] || m?.[2] || "").replace(/\\/g, "/");
  if (!target) return "";
  if (target.startsWith("/")) return target.replace(/^\//, "");
  const dir = base.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (part === "..") dir.pop();
    else if (part && part !== ".") dir.push(part);
  }
  return dir.join("/");
}

function notesTarget(relsXml: string) {
  const m = relsXml.match(
    /Type="[^"]*\/notesSlide"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Type="[^"]*\/notesSlide"/i
  );
  return m?.[1] || m?.[2] || "";
}

export async function pptxToText(buf: ArrayBuffer) {
  const files = await unzip(buf);
  const presRels = files.get("ppt/_rels/presentation.xml.rels") || "";
  const pres = files.get("ppt/presentation.xml") || "";
  const ids = [...pres.matchAll(/r:id="([^"]+)"/g)].map((m) => m[1]);
  const slides: string[] = [];
  for (const id of ids) {
    const path = relTarget(presRels, id, "ppt/presentation.xml");
    if (path.startsWith("ppt/slides/slide") && path.endsWith(".xml") && !path.includes("slideLayout")) {
      slides.push(path);
    }
  }
  if (!slides.length) {
    for (const name of files.keys()) {
      if (/^ppt\/slides\/slide\d+\.xml$/.test(name)) slides.push(name);
    }
    slides.sort((a, b) => {
      const na = Number(a.match(/slide(\d+)/)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)/)?.[1] || 0);
      return na - nb;
    });
  }
  const blocks: string[] = [];
  slides.forEach((path, i) => {
    const slideXml = files.get(path) || "";
    const onSlide = xmlTexts(slideXml);
    const rels = files.get(path.replace("ppt/slides/", "ppt/slides/_rels/") + ".rels") || "";
    const noteRel = notesTarget(rels);
    let say: string[] = [];
    if (noteRel) {
      const notePath = relTarget(`<Relationship Id="n" Target="${noteRel}"/>`, "n", path);
      const notesXml = files.get(notePath) || "";
      say = notesBody(notesXml);
    }
    if (!onSlide.length && !say.length) return;
    const parts = [`Slide ${i + 1}`];
    if (onSlide.length) parts.push(onSlide.join("\n"));
    if (say.length) parts.push("What to say\n" + say.join("\n"));
    blocks.push(parts.join("\n\n"));
  });
  return blocks.join("\n\n");
}
