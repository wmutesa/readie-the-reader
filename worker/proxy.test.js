import { describe, expect, it } from "vitest";
import { handleFetchProxy, isPrivateHost, MAX_BYTES } from "./proxy.js";

const ask = (url, headers = { "x-readie": "1" }) => new Request(`https://reader.example/api/fetch?url=${encodeURIComponent(url)}`, { headers });

it("the link fetcher refuses the old header name", async () => {
  const res = await handleFetchProxy(ask("https://example.com/", { "x-prime-reader": "1" }), { fetch: site("<p>x</p>", "text/html") });
  expect(res.status).toBe(403);
});
const site = (body, type, init = {}) => async () => new Response(body, { headers: { "content-type": type, ...(init.headers ?? {}) }, status: init.status ?? 200 });

/** A body that sends one chunk, waits, then sends another (a slow site). */
const slowBody = (ms) =>
  new ReadableStream({
    async start(c) {
      c.enqueue(new TextEncoder().encode("<p>start</p>"));
      await new Promise((r) => setTimeout(r, ms));
      c.enqueue(new TextEncoder().encode("<p>end</p>"));
      c.close();
    },
  });

describe("handleFetchProxy", () => {
  it("passes a page back with its type and final address", async () => {
    const res = await handleFetchProxy(ask("https://example.com/a"), { fetch: site("<h1>Hi</h1>", "text/html; charset=utf-8") });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(await res.text()).toBe("<h1>Hi</h1>");
  });

  it("opens any kind of link (the reader decides what it is)", async () => {
    const res = await handleFetchProxy(ask("https://example.com/file"), { fetch: site("%PDF-1.4", "application/octet-stream") });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("%PDF-1.4");
  });

  it("lets a slow download finish within the separate total budget", async () => {
    const fetch = async () => new Response(slowBody(120), { headers: { "content-type": "text/html" } });
    const res = await handleFetchProxy(ask("https://slow.example/"), { fetch, connectTimeoutMs: 50 });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<p>start</p><p>end</p>");
  });

  it("cancels a stalled body when the total time expires", async () => {
    let cancelled = false;
    const body = new ReadableStream({ cancel() { cancelled = true; } });
    const res = await handleFetchProxy(ask("https://example.com/"), {
      fetch: async () => new Response(body),
      totalTimeoutMs: 40,
    });
    await expect(res.text()).rejects.toThrow("download took too long");
    expect(cancelled).toBe(true);
    expect(body.locked).toBe(false);
  });

  it("cancels an upstream body when the response is no longer needed", async () => {
    let cancelled = false;
    let signal;
    const body = new ReadableStream({ cancel() { cancelled = true; } });
    const res = await handleFetchProxy(ask("https://example.com/"), {
      fetch: async (_url, init) => {
        signal = init.signal;
        return new Response(body);
      },
    });
    await res.body.cancel();
    expect(cancelled).toBe(true);
    expect(signal.aborted).toBe(true);
    expect(body.locked).toBe(false);
  });

  it("cancels an upstream error response without reading its body", async () => {
    let cancelled = false;
    const body = new ReadableStream({ cancel() { cancelled = true; } });
    const res = await handleFetchProxy(ask("https://example.com/"), {
      fetch: async () => new Response(body, { status: 404 }),
    });
    expect(res.status).toBe(502);
    expect(cancelled).toBe(true);
  });

  it("gives a clear message, not a crash, when the site does not answer in time", async () => {
    const fetch = (_url, init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    const res = await handleFetchProxy(ask("https://hang.example/"), { fetch, connectTimeoutMs: 30 });
    expect(res.status).toBe(504);
    expect(await res.text()).toContain("took too long");
  });

  it("never throws, even when fetching itself blows up", async () => {
    const res = await handleFetchProxy(ask("https://x.example/"), { fetch: () => { throw new TypeError("Illegal invocation"); } });
    expect(res.status).toBe(504);
  });

  it("only answers the reader itself, and only for web links", async () => {
    expect((await handleFetchProxy(ask("https://example.com", {}))).status).toBe(403);
    expect((await handleFetchProxy(ask("ftp://example.com"))).status).toBe(400);
    expect((await handleFetchProxy(ask("not a url"))).status).toBe(400);
  });

  it("refuses private addresses unless allowed (local development)", async () => {
    expect((await handleFetchProxy(ask("http://192.168.1.1/admin"))).status).toBe(400);
    const dev = await handleFetchProxy(ask("http://localhost:5175/x"), { allowLocal: true, fetch: site("ok", "text/plain") });
    expect(dev.status).toBe(200);
    expect(await dev.text()).toBe("ok");
  });

  it("refuses files that say they are too large, and explains site errors", async () => {
    const big = { headers: { "content-length": String(MAX_BYTES + 1) } };
    expect((await handleFetchProxy(ask("https://example.com/big.pdf"), { fetch: site("x", "application/pdf", big) })).status).toBe(413);
    const res = await handleFetchProxy(ask("https://example.com/private"), { fetch: site("no", "text/html", { status: 403 }) });
    expect(res.status).toBe(502);
    expect(await res.text()).toContain("login");
  });
});

describe("safety", () => {
  it("marks fetched content as data that cannot run as a page here, and refuses absurdly long links", async () => {
    const res = await handleFetchProxy(ask("https://example.com/a"), { fetch: site("<script>x</script>", "text/html") });
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    await res.body.cancel();
    expect((await handleFetchProxy(ask(`https://example.com/${"a".repeat(5000)}`))).status).toBe(414);
  });
});

describe("isPrivateHost", () => {
  it("recognises local and private network addresses", () => {
    for (const h of ["localhost", "127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.0.10", "169.254.1.1", "[::1]"]) expect(isPrivateHost(h)).toBe(true);
    for (const h of ["100.64.0.1", "192.0.2.10", "198.51.100.1", "203.0.113.1", "240.0.0.1"]) expect(isPrivateHost(h)).toBe(true);
    for (const h of ["example.com", "172.32.0.1", "8.8.8.8"]) expect(isPrivateHost(h)).toBe(false);
  });
});

describe("redirect safety", () => {
  it("follows relative public redirects manually and preserves the final URL", async () => {
    const calls = [];
    const fetch = async (url, init) => {
      calls.push(url);
      expect(init.redirect).toBe("manual");
      return calls.length === 1 ? new Response(null, { status: 302, headers: { location: "/final" } }) : new Response("ok");
    };
    const res = await handleFetchProxy(ask("https://example.com/start"), { fetch });
    expect(res.status).toBe(200);
    expect(calls).toEqual(["https://example.com/start", "https://example.com/final"]);
    expect(res.headers.get("x-final-url")).toBe("https://example.com/final");
    expect(await res.text()).toBe("ok");
  });

  it.each(["http://localhost/", "http://192.168.1.1/", "ftp://example.com/", "https://user:pass@example.com/"])("rejects unsafe redirect %s before fetching it", async (location) => {
    let calls = 0;
    const fetch = async () => {
      calls++;
      return new Response(null, { status: 302, headers: { location } });
    };
    expect((await handleFetchProxy(ask("https://example.com/"), { fetch })).status).toBe(400);
    expect(calls).toBe(1);
  });

  it("stops redirect loops after five hops", async () => {
    let calls = 0;
    const fetch = async () => {
      calls++;
      return new Response(null, { status: 307, headers: { location: "/loop" } });
    };
    expect((await handleFetchProxy(ask("https://example.com/loop"), { fetch })).status).toBe(502);
    expect(calls).toBe(6);
  });

  it("rejects redirects without a location", async () => {
    const fetch = async () => new Response(null, { status: 302 });
    expect((await handleFetchProxy(ask("https://example.com/"), { fetch })).status).toBe(502);
  });
});
