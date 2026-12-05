// Fetches a link for "Open link". Browsers do not let one site read another site's pages, so the
// reader asks its own server (this code, at /api/fetch) to fetch the link and pass it back.
// Runs in the Cloudflare Worker in production and in the Vite dev server locally.
//
// It never throws: every failure becomes a short plain-text message the reader can show.

export const MAX_BYTES = 50 * 1024 * 1024;
/** How long to wait for the site to start answering. Once it does, the download may take as long as it needs. */
export const CONNECT_TIMEOUT_MS = 25000;

/** Longest link accepted (real links are far shorter; this stops abuse). */
export const MAX_URL_LENGTH = 4096;

// Fetched content is data for the reader, never a page of this site: it cannot run scripts here,
// be sniffed as another type, or be framed.
const SAFE = { "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'", "referrer-policy": "no-referrer" };

const reply = (status, message) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...SAFE } });

// Many sites turn away requests that do not look like a browser.
const BROWSER_HEADERS = {
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf,image/avif,image/webp,image/*;q=0.8,*/*;q=0.7",
  "accept-language": "en-US,en;q=0.9",
  "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
};

/** Private and local addresses are never fetched (unless allowLocal, for the local dev server). */
export function isPrivateHost(hostname) {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  // Conservatively reject IPv6 literals; public DNS names remain supported.
  if (h.includes(":")) return true;
  if (!h.includes(".") || /\.(localhost|local|internal|home\.arpa)$/.test(h)) return true;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b, c] = h.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113);
  }
  return false;
}

/** Passes bytes through, and stops the download if it grows past MAX_BYTES. */
function sizeLimit() {
  let total = 0;
  return new TransformStream({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > MAX_BYTES) controller.error(new Error("too large"));
      else controller.enqueue(chunk);
    },
  });
}

/**
 * @param {Request} request  GET /api/fetch?url=…  with the header X-Readie: 1
 * @param {{ fetch?: typeof fetch, allowLocal?: boolean, connectTimeoutMs?: number }} [options]
 */
export async function handleFetchProxy(request, options = {}) {
  try {
    if (request.method !== "GET") return reply(405, "Only GET is supported.");
    // Only the reader itself asks: a custom header cannot be sent by another site's page without our permission.
    if (request.headers.get("x-readie") !== "1") return reply(403, "Not allowed.");
    const raw = new URL(request.url).searchParams.get("url");
    if (raw && raw.length > MAX_URL_LENGTH) return reply(414, "That link is too long.");
    let target;
    try {
      target = new URL(raw ?? "");
    } catch {
      return reply(400, "That is not a valid link.");
    }
    if (target.protocol !== "http:" && target.protocol !== "https:") return reply(400, "Only web links (http or https) can be opened.");
    if (target.username || target.password) return reply(400, "Links containing credentials cannot be opened.");
    if (!options.allowLocal && isPrivateHost(target.hostname)) return reply(400, "Links to private or local addresses cannot be opened.");

    // The timer only covers waiting for the site to answer; it is cleared as soon as the answer starts.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.connectTimeoutMs ?? CONNECT_TIMEOUT_MS);
    let upstream;
    try {
      for (let redirects = 0; ; redirects++) {
        upstream = await (options.fetch ?? fetch)(target.toString(), { redirect: "manual", headers: BROWSER_HEADERS, signal: controller.signal });
        if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
        const location = upstream.headers.get("location");
        await upstream.body?.cancel();
        if (!location || redirects >= 5) return reply(502, "The site returned an invalid or excessive redirect.");
        let next;
        try { next = new URL(location, target); }
        catch { return reply(502, "The site returned an invalid redirect."); }
        if (!["http:", "https:"].includes(next.protocol) || next.username || next.password ||
            next.href.length > MAX_URL_LENGTH || (!options.allowLocal && isPrivateHost(next.hostname))) {
          return reply(400, "The site redirected to a link that cannot be opened.");
        }
        target = next;
      }
    } catch {
      return reply(504, controller.signal.aborted ? "The site took too long to answer. Try again in a moment." : "The site could not be reached.");
    } finally {
      clearTimeout(timer);
    }
    if (!upstream.ok) {
      const why = upstream.status === 401 || upstream.status === 403 ? " It may need a login, or it may refuse automated readers." : upstream.status === 404 ? " The page was not found." : "";
      return reply(502, `The site answered with an error (${upstream.status}).${why}`);
    }
    if (Number(upstream.headers.get("content-length") ?? 0) > MAX_BYTES) return reply(413, "That file is too large to open (over 50 MB).");

    const headers = new Headers({ "cache-control": "no-store", "x-final-url": upstream.url || target.toString(), ...SAFE });
    headers.set("content-type", upstream.headers.get("content-type") || "application/octet-stream");
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) headers.set("x-file-name", disposition);
    // Stream the body straight through: fast, and light on the server.
    return new Response(upstream.body ? upstream.body.pipeThrough(sizeLimit()) : null, { status: 200, headers });
  } catch {
    return reply(502, "The link could not be opened.");
  }
}
