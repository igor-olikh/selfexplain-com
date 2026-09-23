export function isVideoUrl(raw: string) {
  const s = String(raw || "").trim();
  if (!s) return false;
  let href = s;
  if (!/^https?:\/\//i.test(href)) href = "https://" + href;
  try {
    const host = new URL(href).hostname.replace(/^www\./i, "").toLowerCase();
    return (
      host === "youtu.be" ||
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host.endsWith(".youtube.com") ||
      host === "tiktok.com" ||
      host.endsWith(".tiktok.com") ||
      host === "instagram.com" ||
      host.endsWith(".instagram.com") ||
      host === "instagr.am"
    );
  } catch {
    return false;
  }
}
