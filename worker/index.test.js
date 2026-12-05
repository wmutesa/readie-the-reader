import { describe, expect, it, vi } from "vitest";
import worker, { withDesktopAccess } from "./index.js";

const env = { ASSETS: { fetch: async () => new Response("asset") } };
const req = (method, origin) => new Request("https://reader.example/api/fetch?url=https%3A%2F%2Fexample.com", { method, headers: { ...(origin ? { origin } : {}), "x-readie": "1" } });

describe("desktop access to the link fetcher", () => {
  it("answers the desktop app's preflight, and only the desktop app's", async () => {
    const ok = await worker.fetch(req("OPTIONS", "tauri://localhost"), env);
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe("tauri://localhost");
    expect(ok.headers.get("access-control-allow-headers")).toContain("x-readie");
    expect((await worker.fetch(req("OPTIONS", "https://evil.example"), env)).status).toBe(403);
  });

  it("lets desktop apps read the answer; other websites get no cross-origin access", () => {
    const answer = new Response("hi", { headers: { "content-type": "text/html", "x-final-url": "https://example.com/" } });
    const desktop = withDesktopAccess(req("GET", "http://tauri.localhost"), answer);
    expect(desktop.headers.get("access-control-allow-origin")).toBe("http://tauri.localhost");
    expect(desktop.headers.get("access-control-expose-headers")).toContain("x-final-url");
    const other = withDesktopAccess(req("GET", "https://evil.example"), new Response("hi"));
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });
});


describe("web link request admission", () => {
  it("rejects an unrelated browser origin without calling the rate limiter", async () => {
    const limit = vi.fn();
    const res = await worker.fetch(req("GET", "https://other.example"), { ...env, LINK_LIMITER: { limit } });
    expect(res.status).toBe(403);
    expect(limit).not.toHaveBeenCalled();
  });

  it("keeps link fetching unavailable when the limiter binding is missing", async () => {
    const res = await worker.fetch(req("GET", "tauri://localhost"), env);
    expect(res.status).toBe(503);
    expect(res.headers.get("access-control-allow-origin")).toBe("tauri://localhost");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("applies the limiter to a same-origin request and sends a retry hint", async () => {
    const limit = vi.fn().mockResolvedValue({ success: false });
    const request = req("GET", "https://reader.example");
    request.headers.set("cf-connecting-ip", "192.0.2.5");
    const res = await worker.fetch(request, { ...env, LINK_LIMITER: { limit } });
    expect(limit).toHaveBeenCalledWith({ key: "192.0.2.5" });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
  });

  it("preserves desktop CORS when the visitor has reached the limit", async () => {
    const limit = vi.fn().mockResolvedValue({ success: false });
    const res = await worker.fetch(req("GET", "tauri://localhost"), { ...env, LINK_LIMITER: { limit } });
    expect(res.status).toBe(429);
    expect(res.headers.get("access-control-allow-origin")).toBe("tauri://localhost");
  });
});
