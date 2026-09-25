const UA =
  "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
const YT_UA = "com.google.android.youtube/20.10.38 (Linux; U; Android 13) gzip";
const MAX_TEXT = 100_000;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function parseVideo(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  let href = s;
  if (!/^https?:\/\//i.test(href)) href = "https://" + href;
  let u;
  try {
    u = new URL(href);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./i, "").toLowerCase();
  if (host === "youtu.be") {
    const id = u.pathname.split("/").filter(Boolean)[0] || "";
    return id.length >= 11 ? { kind: "youtube", id: id.slice(0, 11), url: href } : null;
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com" || host.endsWith(".youtube.com")) {
    const v = u.searchParams.get("v");
    if (v) return { kind: "youtube", id: v.slice(0, 11), url: href };
    const parts = u.pathname.split("/").filter(Boolean);
    if ((parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live") && parts[1]) {
      return { kind: "youtube", id: parts[1].slice(0, 11), url: href };
    }
    return null;
  }
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    return { kind: "tiktok", id: "", url: href };
  }
  if (host === "instagram.com" || host.endsWith(".instagram.com") || host === "instagr.am") {
    return { kind: "instagram", id: "", url: href };
  }
  return null;
}

function json3ToText(raw) {
  const j = JSON.parse(raw);
  const parts = [];
  for (const ev of j.events || []) {
    if (!ev?.segs) continue;
    const line = ev.segs.map((s) => String(s.utf8 || "")).join("");
    const t = line.replace(/\n/g, " ").trim();
    if (t) parts.push(t);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function vttToText(raw) {
  return String(raw || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter(
      (l) =>
        l &&
        !/^WEBVTT/i.test(l) &&
        !/^Kind:/i.test(l) &&
        !/^Language:/i.test(l) &&
        !/-->/.test(l) &&
        !/^\d+$/.test(l) &&
        !/^NOTE/.test(l)
    )
    .map((l) => l.replace(/<[^>]+>/g, "").trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function xmlCaptionsToText(raw) {
  const text = String(raw || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  return text;
}

function clipText(s) {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > MAX_TEXT ? t.slice(0, MAX_TEXT) : t;
}

function wantLang(lang) {
  const l = String(lang || "en").toLowerCase();
  if (l.startsWith("uk") || l.startsWith("ua")) return "uk";
  if (l.startsWith("ru")) return "ru";
  return "en";
}

function scoreTrack(track, want) {
  const code = String(track.languageCode || "").toLowerCase();
  const asr = track.kind === "asr" ? 0 : 2;
  if (code === want || code.startsWith(want + "-")) return 20 + asr;
  if (want !== "en" && (code === "en" || code.startsWith("en-"))) return 5 + asr;
  return asr;
}

async function youtubeViaKome(id) {
  const res = await fetch("https://kome.ai/api/transcript", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({ video_id: id, format: true }),
  });
  if (!res.ok) throw Object.assign(new Error("VIDEO_FETCH"), { code: "VIDEO_FETCH" });
  const data = await res.json().catch(() => ({}));
  const text = clipText(data.transcript || data.text || "");
  if (!text) throw Object.assign(new Error("VIDEO_NO_CAPTIONS"), { code: "VIDEO_NO_CAPTIONS" });
  return text;
}

async function youtubeDirect(id, lang) {
  const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": YT_UA,
    },
    body: JSON.stringify({
      context: {
        client: { clientName: "ANDROID", clientVersion: "20.10.38", hl: wantLang(lang) },
      },
      videoId: id,
    }),
  });
  if (!res.ok) throw Object.assign(new Error("VIDEO_FETCH"), { code: "VIDEO_FETCH" });
  const data = await res.json();
  const tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  if (!Array.isArray(tracks) || !tracks.length) {
    throw Object.assign(new Error("VIDEO_NO_CAPTIONS"), { code: "VIDEO_NO_CAPTIONS" });
  }
  const want = wantLang(lang);
  tracks.sort((a, b) => scoreTrack(b, want) - scoreTrack(a, want));
  const track = tracks[0];
  const base = String(track.baseUrl || "");
  if (!base) throw Object.assign(new Error("VIDEO_NO_CAPTIONS"), { code: "VIDEO_NO_CAPTIONS" });
  const url = base.includes("fmt=") ? base : `${base}&fmt=json3`;
  const cap = await fetch(url, { headers: { "User-Agent": YT_UA } });
  if (!cap.ok) throw Object.assign(new Error("VIDEO_FETCH"), { code: "VIDEO_FETCH" });
  const body = await cap.text();
  let text = "";
  const ct = cap.headers.get("content-type") || "";
  if (ct.includes("json") || body.trim().startsWith("{")) {
    try {
      text = json3ToText(body);
    } catch {
      text = "";
    }
  }
  if (!text && (ct.includes("vtt") || body.trim().startsWith("WEBVTT"))) text = vttToText(body);
  if (!text) text = xmlCaptionsToText(body);
  text = clipText(text);
  if (!text) throw Object.assign(new Error("VIDEO_NO_CAPTIONS"), { code: "VIDEO_NO_CAPTIONS" });
  const title = String(data?.videoDetails?.title || "").trim();
  return title ? `${title}\n\n${text}` : text;
}

async function youtubeTranscript(id, lang) {
  try {
    const text = await youtubeDirect(id, lang);
    return { text, kind: "youtube" };
  } catch {
    const text = await youtubeViaKome(id);
    return { text, kind: "youtube" };
  }
}

function extractArray(html, key) {
  const needle = `"${key}":`;
  const i = html.indexOf(needle);
  if (i < 0) return [];
  const s = html.slice(i + needle.length).trim();
  if (!s.startsWith("[")) return [];
  let depth = 0;
  for (let k = 0; k < s.length; k++) {
    const ch = s[k];
    if (ch === "[") depth++;
    else if (ch === "]") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(s.slice(0, k + 1));
        } catch {
          return [];
        }
      }
    }
  }
  return [];
}

function captionUrls(items) {
  const out = [];
  for (const it of Array.isArray(items) ? items : []) {
    const url =
      it?.Url ||
      it?.url ||
      it?.UrlList?.[0] ||
      it?.urlList?.[0] ||
      it?.WebVttUrl ||
      it?.webVttUrl ||
      "";
    if (url) out.push({ url: String(url).replace(/\\u002F/g, "/"), lang: String(it.LanguageCodeName || it.languageCode || it.lang || "") });
  }
  return out;
}

function unescapeJsonString(raw) {
  try {
    return JSON.parse(`"${String(raw || "")}"`);
  } catch {
    return String(raw || "");
  }
}

function tiktokDesc(html) {
  const m = String(html || "").match(/"desc":"((?:\\.|[^"\\])*)"/);
  if (!m) return "";
  return unescapeJsonString(m[1]).replace(/\s+/g, " ").trim();
}

async function metaText(url) {
  try {
    const res = await fetch("https://api.microlink.io/?url=" + encodeURIComponent(url), {
      headers: { Accept: "application/json", "User-Agent": UA },
    });
    if (!res.ok) return "";
    const data = await res.json();
    const d = data?.data || {};
    return clipText(d.description || d.title || "");
  } catch {
    return "";
  }
}

async function tiktokTranscript(url, lang) {
  let text = "";
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (res.ok) {
      const html = await res.text();
      const urls = [
        ...captionUrls(extractArray(html, "subtitleInfos")),
        ...captionUrls(extractArray(html, "captionInfos")),
      ];
      const want = wantLang(lang);
      urls.sort((a, b) => {
        const al = a.lang.toLowerCase();
        const bl = b.lang.toLowerCase();
        const as = al.startsWith(want) || al.startsWith("en") ? 1 : 0;
        const bs = bl.startsWith(want) || bl.startsWith("en") ? 1 : 0;
        return bs - as;
      });
      if (urls[0]?.url) {
        const cap = await fetch(urls[0].url, { headers: { "User-Agent": UA } });
        if (cap.ok) {
          const body = await cap.text();
          text = body.trim().startsWith("WEBVTT") ? vttToText(body) : xmlCaptionsToText(body);
        }
      }
      if (!text) text = tiktokDesc(html);
    }
  } catch {
    text = "";
  }
  text = clipText(text);
  if (text.length < 20) text = await metaText(url);
  if (!text || text.length < 20) {
    throw Object.assign(new Error("VIDEO_NO_CAPTIONS"), { code: "VIDEO_NO_CAPTIONS" });
  }
  return { text, kind: "tiktok" };
}

function captionFromIgMeta(title, desc) {
  const fromTitle = String(title || "").match(/on Instagram:\s*"([\s\S]*)"\s*$/i);
  if (fromTitle) return fromTitle[1].replace(/\\"/g, '"').trim();
  const fromDesc = String(desc || "").match(/[“"]([\s\S]+?)[”"]\s*\.?\s*$/);
  if (fromDesc) return fromDesc[1].trim();
  return "";
}

async function instagramTranscript(url) {
  const href = String(url || "");
  try {
    const res = await fetch("https://api.microlink.io/?url=" + encodeURIComponent(href), {
      headers: { Accept: "application/json", "User-Agent": UA },
    });
    if (res.ok) {
      const data = await res.json();
      const d = data?.data || {};
      const cap = captionFromIgMeta(d.title, d.description);
      const text = clipText(cap || d.description || d.title || "");
      if (text.length >= 20) return { text, kind: "instagram" };
    }
  } catch {
    /* try jina */
  }
  const res = await fetch("https://r.jina.ai/" + href, {
    headers: { "User-Agent": UA, Accept: "text/plain" },
  });
  if (!res.ok) throw Object.assign(new Error("VIDEO_FETCH"), { code: "VIDEO_FETCH" });
  const body = await res.text();
  const title = (body.match(/^Title:\s*(.+)$/m) || [])[1] || "";
  const cap = captionFromIgMeta(title, body);
  const text = clipText(cap || title);
  if (!text || text.length < 20) {
    throw Object.assign(new Error("VIDEO_NO_CAPTIONS"), { code: "VIDEO_NO_CAPTIONS" });
  }
  return { text, kind: "instagram" };
}

export async function pullTranscript(url, lang) {
  const parsed = parseVideo(url);
  if (!parsed) throw Object.assign(new Error("VIDEO_BAD_URL"), { code: "VIDEO_BAD_URL" });
  if (parsed.kind === "youtube") return youtubeTranscript(parsed.id, lang);
  if (parsed.kind === "tiktok") return tiktokTranscript(parsed.url, lang);
  if (parsed.kind === "instagram") return instagramTranscript(parsed.url);
  throw Object.assign(new Error("VIDEO_BAD_URL"), { code: "VIDEO_BAD_URL" });
}

export async function dispatchTranscript(request) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (path !== "/api/transcript" || request.method.toUpperCase() !== "POST") {
    return json({ error: "NOT_FOUND" }, 404);
  }
  const body = await request.json().catch(() => ({}));
  try {
    const data = await pullTranscript(body.url, body.lang);
    return json({ text: data.text, kind: data.kind });
  } catch (e) {
    const code = e?.code || "VIDEO_FETCH";
    return json({ error: code }, 400);
  }
}
