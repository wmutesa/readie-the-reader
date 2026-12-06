// Readie's Cloudflare Worker: serves the app's files, plus /api/fetch for "Open link".
import { handleAccount } from "./account.js";
import { handleFetchProxy } from "./proxy.js";

/**
 * The desktop apps (Tauri) load the reader from their own app origin and ask this Worker to fetch
 * links. Only these origins get cross-origin access; ordinary websites still cannot use the fetcher.
 */
export const DESKTOP_ORIGINS = new Set(["tauri://localhost", "http://tauri.localhost", "https://tauri.localhost"]);

/** Adds the cross-origin headers for a desktop app's request; other requests are left as they are. */
export function withDesktopAccess(request, response) {
  const origin = request.headers.get("origin");
  if (!origin || !DESKTOP_ORIGINS.has(origin)) return response;
  const headers = new Headers(response.headers);
  headers.set("access-control-allow-origin", origin);
  headers.set("access-control-expose-headers", "content-type, x-final-url");
  headers.append("vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/account" || url.pathname.startsWith("/api/account/")) return handleAccount(request, env);
    if (url.pathname === "/api/fetch") {
      // The desktop app's browser engine asks first whether it may send the X-Readie header.
      if (request.method === "OPTIONS") {
        const origin = request.headers.get("origin");
        if (!origin || !DESKTOP_ORIGINS.has(origin)) return new Response(null, { status: 403 });
        return new Response(null, {
          status: 204,
          headers: { "access-control-allow-origin": origin, "access-control-allow-methods": "GET", "access-control-allow-headers": "x-readie", "access-control-max-age": "86400", vary: "Origin" },
        });
      }
      // Browser-origin checks are defense in depth, not authentication.
      const origin = request.headers.get("origin");
      if (request.headers.get("sec-fetch-site") === "cross-site" && !DESKTOP_ORIGINS.has(origin)) {
        return new Response("Not allowed.", { status: 403 });
      }
      if (origin && origin !== url.origin && !DESKTOP_ORIGINS.has(origin)) {
        return new Response("Not allowed.", { status: 403 });
      }
      // Reject invalid requests before consuming the visitor's rate limit.
      if (request.method !== "GET" || request.headers.get("x-readie") !== "1") {
        return withDesktopAccess(request, await handleFetchProxy(request));
      }
      // A missing binding must not leave the public proxy unmetered.
      if (!env.LINK_LIMITER) {
        return withDesktopAccess(request, new Response("Opening links is temporarily unavailable.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } }));
      }
      const key = request.headers.get("cf-connecting-ip") ?? "anonymous";
      const { success } = await env.LINK_LIMITER.limit({ key });
      if (!success) return withDesktopAccess(request, new Response("Too many links at once. Wait a minute and try again.", { status: 429, headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "60" } }));
      return withDesktopAccess(request, await handleFetchProxy(request));
    }
    // The web app lives under /app. Files under it are served as they are; any other address under
    // /app opens the app's page (the app reads the address itself).
    if (url.pathname === "/app" || url.pathname.startsWith("/app/")) {
      const file = await env.ASSETS.fetch(request);
      if (file.status !== 404) return file;
      return env.ASSETS.fetch(new Request(new URL("/app/index.html", url), request));
    }
    return env.ASSETS.fetch(request);
  },
};
