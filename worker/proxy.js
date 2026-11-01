// Fetches a web page for "Open link". Browsers do not let one site read another site's pages, so the
// reader asks its own server (this code, at /api/fetch) to fetch the link and pass it back.
// Runs in the Cloudflare Worker in production and in the Vite dev server locally.

const ALLOWED_TYPES = [/^text\/html/, /^application\/xhtml\+xml/, /^text\/plain/, /^text\/markdown/, /^application\/pdf/, /^image\/(png|jpeg|gif|webp|bmp)/];
export const MAX_BYTES = 20 * 1024 * 1024;
const TIMEOUT_MS = 15000;

const reply = (status, message) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

/** Private and local addresses are never fetched (unless allowLocal, for the local dev server). */
export function isPrivateHost(hostname) {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return (
    h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") ||
    h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80") ||
    /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) || /^0\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

/**
 * @param {Request} request  GET /api/fetch?url=…  with the header X-Prime-Reader: 1
 * @param {{ fetch?: typeof fetch, allowLocal?: boolean }} [options]
 */
export async function handleFetchProxy(request, options = {}) {
  const fetchImpl = options.fetch ?? fetch;
  if (request.method !== "GET") return reply(405, "Only GET is supported.");
  // Only the reader itself asks: a custom header cannot be sent by another site's page without our permission.
  if (request.headers.get("x-prime-reader") !== "1") return reply(403, "Not allowed.");
  const raw = new URL(request.url).searchParams.get("url");
  let target;
  try {
    target = new URL(raw ?? "");
  } catch {
    return reply(400, "That is not a valid link.");
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") return reply(400, "Only web links (http or https) can be opened.");
  if (!options.allowLocal && isPrivateHost(target.hostname)) return reply(400, "Links to private or local addresses cannot be opened.");

  let upstream;
  try {
    upstream = await fetchImpl(target.toString(), {
      redirect: "follow",
      headers: { accept: "text/html,application/xhtml+xml,application/pdf,image/*,text/plain;q=0.9,*/*;q=0.5", "user-agent": "Mozilla/5.0 (PRIME Reader link import)" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return reply(502, "The site could not be reached.");
  }
  if (!upstream.ok) return reply(502, `The site answered with an error (${upstream.status}).`);
  const type = (upstream.headers.get("content-type") ?? "").toLowerCase();
  if (!ALLOWED_TYPES.some((re) => re.test(type))) return reply(415, "That link is not a web page, PDF, image or text file.");
  if (Number(upstream.headers.get("content-length") ?? 0) > MAX_BYTES) return reply(413, "That file is too large to open (over 20 MB).");

  // Read at most MAX_BYTES, even if the site did not say how big it is.
  const reader = upstream.body?.getReader();
  const chunks = [];
  let total = 0;
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        return reply(413, "That file is too large to open (over 20 MB).");
      }
      chunks.push(value);
    }
  }
  const body = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    body.set(chunk, at);
    at += chunk.byteLength;
  }
  return new Response(body, { status: 200, headers: { "content-type": type, "x-final-url": upstream.url || target.toString(), "cache-control": "no-store" } });
}
