import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import { dispatch } from "./api/feynman.mjs";
import { dispatchAuth } from "./api/auth.mjs";
import { dispatchTranscript } from "./api/transcript.mjs";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));

app.use("/api", async (req, res) => {
  try {
    const url = `http://127.0.0.1${req.originalUrl}`;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (typeof v === "string") headers.set(k, v);
      else if (Array.isArray(v)) headers.set(k, v.join(", "));
    }
    const init = { method: req.method, headers };
    if (req.method !== "GET" && req.method !== "HEAD") {
      const apple = req.originalUrl.includes("/api/auth/apple/callback");
      if (apple) {
        init.body = new URLSearchParams(req.body || {}).toString();
        headers.set("content-type", "application/x-www-form-urlencoded");
      } else {
        init.body = JSON.stringify(req.body || {});
      }
    }
    const request = new Request(url, init);
    const path = req.originalUrl.split("?")[0];
    const response = path.startsWith("/api/transcript")
      ? await dispatchTranscript(request)
      : path.startsWith("/api/auth") ||
          path.startsWith("/api/book") ||
          path.startsWith("/api/run") ||
          path.startsWith("/api/prefs")
        ? await dispatchAuth(request, process.env)
        : await dispatch(request, process.env);
    const loc = response.headers.get("location");
    if (loc) res.set("location", loc);
    const setCookies =
      typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
    for (const c of setCookies) res.append("set-cookie", c);
    const text = await response.text();
    res.status(response.status);
    const type = response.headers.get("content-type");
    if (type) res.set("content-type", type);
    res.send(text);
  } catch (e) {
    res.status(500).json({ error: "MODEL", message: e.message });
  }
});

const dist = path.join(__dirname, "dist");
if (process.env.NODE_ENV === "production" && fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/.*/, (_req, res) => {
    res.sendFile(path.join(dist, "index.html"));
  });
}

app.listen(PORT, () => {
  console.log(`selfexplain api http://127.0.0.1:${PORT}`);
});
