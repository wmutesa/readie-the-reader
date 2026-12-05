// Fetches a link for "Open link". Browsers do not let one site read another site's pages, so the
// reader asks its own server (this code, at /api/fetch) to fetch the link and pass it back.
// Runs in the Cloudflare Worker in production and in the Vite dev server locally.
//
// It never throws: every failure becomes a short plain-text message the reader can show.

export const MAX_BYTES = 50 * 1024 * 1024;
/** Time to receive final response headers, including redirects. */
export const CONNECT_TIMEOUT_MS = 25000;
/** Total time for redirects, response headers and the download body. */
export const TOTAL_TIMEOUT_MS = 90000;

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

function validateTarget(raw, options, base) {
  if (!raw) return { error: "That is not a valid link.", status: 400 };
  if (raw.length > MAX_URL_LENGTH) return { error: "That link is too long.", status: 414 };
  let url;
  try {
    url = new URL(raw, base);
  } catch {
    return { error: "That is not a valid link.", status: 400 };
  }
  if (url.href.length > MAX_URL_LENGTH) return { error: "That link is too long.", status: 414 };
  if (!["http:", "https:"].includes(url.protocol)) return { error: "Only web links (http or https) can be opened.", status: 400 };
  if (url.username || url.password) return { error: "Links containing credentials cannot be opened.", status: 400 };
  if (!options.allowLocal && isPrivateHost(url.hostname)) return { error: "Links to private or local addresses cannot be opened.", status: 400 };
  return { url };
}

function download(body, abort, cleanup) {
  const reader = body.getReader();
  let received = 0;
  let finished = false;
  let onAbort;

  function finish() {
    finished = true;
    abort.signal.removeEventListener("abort", onAbort);
    cleanup();
  }

  function cancelSource(reason) {
    const cancelled = reader.cancel(reason).catch(() => {});
    reader.releaseLock();
    return cancelled;
  }

  return new ReadableStream({
    start(controller) {
      onAbort = () => {
        finish();
        controller.error(abort.signal.reason);
        void cancelSource(abort.signal.reason);
      };
      if (abort.signal.aborted) onAbort();
      else abort.signal.addEventListener("abort", onAbort, { once: true });
    },
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (finished) return;
        if (done) {
          finish();
          reader.releaseLock();
          controller.close();
          return;
        }
        received += value.byteLength;
        if (received > MAX_BYTES) {
          abort.abort(new Error("That file is too large to open (over 50 MB)."));
          return;
        }
        controller.enqueue(value);
      } catch (error) {
        if (finished) return;
        finish();
        reader.releaseLock();
        controller.error(error);
      }
    },
    cancel(reason) {
      finish();
      abort.abort(reason);
      return cancelSource(reason);
    },
  });
}

/**
 * @param {Request} request  GET /api/fetch?url=…  with the header X-Readie: 1
 * @param {{ fetch?: typeof fetch, allowLocal?: boolean, connectTimeoutMs?: number, totalTimeoutMs?: number }} [options]
 */
export async function handleFetchProxy(request, options = {}) {
  try {
    if (request.method !== "GET") return reply(405, "Only GET is supported.");
    // Only the reader itself asks: a custom header cannot be sent by another site's page without our permission.
    if (request.headers.get("x-readie") !== "1") return reply(403, "Not allowed.");
    const parsed = validateTarget(new URL(request.url).searchParams.get("url"), options);
    if (!parsed.url) return reply(parsed.status, parsed.error);
    let target = parsed.url;
    const abort = new AbortController();
    const onClientAbort = () => abort.abort(request.signal.reason);
    if (request.signal.aborted) onClientAbort();
    else request.signal.addEventListener("abort", onClientAbort, { once: true });
    const connectTimer = setTimeout(() => abort.abort(new Error("The site took too long to answer.")), options.connectTimeoutMs ?? CONNECT_TIMEOUT_MS);
    const totalTimer = setTimeout(() => abort.abort(new Error("The link download took too long.")), options.totalTimeoutMs ?? TOTAL_TIMEOUT_MS);
    function cleanup() {
      clearTimeout(connectTimer);
      clearTimeout(totalTimer);
      request.signal.removeEventListener("abort", onClientAbort);
    }

    let upstream;
    let streaming = false;
    try {
      for (let redirects = 0; ; redirects++) {
        abort.signal.throwIfAborted();
        upstream = await (options.fetch ?? fetch)(target.toString(), { redirect: "manual", headers: BROWSER_HEADERS, signal: abort.signal });
        if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
        const location = upstream.headers.get("location");
        void upstream.body?.cancel().catch(() => {});
        if (!location || redirects >= 5) return reply(502, "The site returned an invalid or excessive redirect.");
        const next = validateTarget(location, options, target);
        if (!next.url) return reply(400, "The site redirected to a link that cannot be opened.");
        target = next.url;
      }
      clearTimeout(connectTimer);
      abort.signal.throwIfAborted();
      if (!upstream.ok) {
        const why = upstream.status === 401 || upstream.status === 403 ? " It may need a login, or it may refuse automated readers." : upstream.status === 404 ? " The page was not found." : "";
        return reply(502, `The site answered with an error (${upstream.status}).${why}`);
      }
      if (Number(upstream.headers.get("content-length") ?? 0) > MAX_BYTES) return reply(413, "That file is too large to open (over 50 MB).");

      const headers = new Headers({ "cache-control": "no-store", "x-final-url": upstream.url || target.toString(), ...SAFE });
      headers.set("content-type", upstream.headers.get("content-type") || "application/octet-stream");
      const disposition = upstream.headers.get("content-disposition");
      if (disposition) headers.set("x-file-name", disposition);
      if (!upstream.body) return new Response(null, { status: 200, headers });
      const response = new Response(download(upstream.body, abort, cleanup), { status: 200, headers });
      streaming = true;
      return response;
    } catch {
      return reply(504, abort.signal.aborted ? "The site took too long to answer. Try again in a moment." : "The site could not be reached.");
    } finally {
      if (!streaming) {
        cleanup();
        if (!upstream?.body?.locked) void upstream?.body?.cancel().catch(() => {});
      }
    }
  } catch {
    return reply(502, "The link could not be opened.");
  }
}
