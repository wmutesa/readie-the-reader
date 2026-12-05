import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { handleFetchProxy } from "../../worker/proxy.js";

/**
 * Local development only: the same /api/fetch the Cloudflare Worker provides (for "Open link"), and
 * /__fixtures/ serving tests/fixtures so browser tests can open a local web page and files.
 */
function devServer(): Plugin {
  const fixtures = path.resolve(import.meta.dirname, "../../tests/fixtures");
  return {
    name: "readie-dev",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.pathname === "/api/fetch") {
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) if (typeof value === "string") headers.set(key, value);
          const controller = new AbortController();
          const disconnect = () => controller.abort();
          res.once("close", disconnect);
          try {
            const response = await handleFetchProxy(new Request(url, { headers, method: req.method, signal: controller.signal }), { allowLocal: true });
            const body = Buffer.from(await response.arrayBuffer());
            if (res.destroyed) return;
            res.statusCode = response.status;
            response.headers.forEach((value, key) => res.setHeader(key, value));
            res.end(body);
          } catch {
            if (res.destroyed) return;
            res.statusCode = 502;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end("The link download did not finish. Check your connection and try again.");
          } finally {
            res.removeListener("close", disconnect);
          }
          return;
        }
        if (url.pathname.startsWith("/__fixtures/")) {
          const file = path.join(fixtures, path.basename(url.pathname));
          if (!fs.existsSync(file)) {
            // Like a real site: a missing page is a 404 (not the app's own start page).
            res.statusCode = 404;
            res.end("Not found");
            return;
          }
          const types: Record<string, string> = { ".html": "text/html; charset=utf-8", ".pdf": "application/pdf", ".png": "image/png", ".txt": "text/plain; charset=utf-8" };
          res.setHeader("content-type", types[path.extname(file)] ?? "application/octet-stream");
          res.end(fs.readFileSync(file));
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), devServer()],
  server: { port: 5175, strictPort: true },
  // The web app is served under /app; the home page (site/) is copied to the root after the build.
  build: { rollupOptions: { input: { app: path.resolve(import.meta.dirname, "app/index.html") } } },
  preview: { port: 5175, strictPort: true },
});
