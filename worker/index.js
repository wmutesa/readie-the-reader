// PRIME Reader's Cloudflare Worker: serves the app's files, plus /api/fetch for "Open link".
import { handleFetchProxy } from "./proxy.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/fetch") {
      // Optional rate limit per visitor (see docs/ARCHITECTURE.md: add a "LINK_LIMITER" rate-limit binding).
      if (env.LINK_LIMITER) {
        const key = request.headers.get("cf-connecting-ip") ?? "anonymous";
        const { success } = await env.LINK_LIMITER.limit({ key });
        if (!success) return new Response("Too many links at once. Wait a minute and try again.", { status: 429, headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "60" } });
      }
      return handleFetchProxy(request);
    }
    return env.ASSETS.fetch(request);
  },
};
