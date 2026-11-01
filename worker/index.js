// PRIME Reader's Cloudflare Worker: serves the app's files, plus /api/fetch for "Open link".
import { handleFetchProxy } from "./proxy.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/fetch") return handleFetchProxy(request);
    return env.ASSETS.fetch(request);
  },
};
