import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

function whyPage() {
  const rewrite = (req: { url?: string }) => {
    const url = req.url || "";
    const q = url.indexOf("?");
    const path = q === -1 ? url : url.slice(0, q);
    const pages: Record<string, string> = {
      "/why": "/why.html",
      "/about": "/about.html",
      "/worth": "/worth.html",
    };
    if (pages[path]) req.url = pages[path] + (q === -1 ? "" : url.slice(q));
  };
  return {
    name: "why-page",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), whyPage()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:3001",
    },
  },
});
