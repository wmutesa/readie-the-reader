import { describe, expect, it } from "vitest";
import { handleFetchProxy, isPrivateHost, MAX_BYTES } from "./proxy.js";

const ask = (url, headers = { "x-prime-reader": "1" }) => new Request(`https://reader.example/api/fetch?url=${encodeURIComponent(url)}`, { headers });
const site = (body, type, init = {}) => async () => new Response(body, { headers: { "content-type": type, ...(init.headers ?? {}) }, status: init.status ?? 200 });

describe("handleFetchProxy", () => {
  it("passes a web page back with its type and final address", async () => {
    const res = await handleFetchProxy(ask("https://example.com/a"), { fetch: site("<h1>Hi</h1>", "text/html; charset=utf-8") });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(await res.text()).toBe("<h1>Hi</h1>");
  });

  it("only answers the reader itself, and only for web links", async () => {
    expect((await handleFetchProxy(ask("https://example.com", {}))).status).toBe(403);
    expect((await handleFetchProxy(ask("ftp://example.com"))).status).toBe(400);
    expect((await handleFetchProxy(ask("not a url"))).status).toBe(400);
  });

  it("refuses private addresses unless allowed (local development)", async () => {
    expect((await handleFetchProxy(ask("http://192.168.1.1/admin"))).status).toBe(400);
    expect((await handleFetchProxy(ask("http://localhost:5175/x"), { allowLocal: true, fetch: site("ok", "text/plain") })).status).toBe(200);
  });

  it("refuses other kinds of files and files that are too large", async () => {
    expect((await handleFetchProxy(ask("https://example.com/app.exe"), { fetch: site("x", "application/octet-stream") })).status).toBe(415);
    const big = { headers: { "content-length": String(MAX_BYTES + 1) } };
    expect((await handleFetchProxy(ask("https://example.com/big.pdf"), { fetch: site("x", "application/pdf", big) })).status).toBe(413);
  });

  it("says so when the site fails", async () => {
    expect((await handleFetchProxy(ask("https://example.com/missing"), { fetch: site("no", "text/html", { status: 404 }) })).status).toBe(502);
  });
});

describe("isPrivateHost", () => {
  it("recognises local and private network addresses", () => {
    for (const h of ["localhost", "127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.0.10", "169.254.1.1", "[::1]"]) expect(isPrivateHost(h)).toBe(true);
    for (const h of ["example.com", "172.32.0.1", "8.8.8.8"]) expect(isPrivateHost(h)).toBe(false);
  });
});
