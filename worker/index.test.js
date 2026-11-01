import { describe, expect, it } from "vitest";
import worker, { withDesktopAccess } from "./index.js";

const env = { ASSETS: { fetch: async () => new Response("asset") } };
const req = (method, origin) => new Request("https://reader.example/api/fetch?url=https%3A%2F%2Fexample.com", { method, headers: { ...(origin ? { origin } : {}), "x-prime-reader": "1" } });

describe("desktop access to the link fetcher", () => {
  it("answers the desktop app's preflight, and only the desktop app's", async () => {
    const ok = await worker.fetch(req("OPTIONS", "tauri://localhost"), env);
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe("tauri://localhost");
    expect(ok.headers.get("access-control-allow-headers")).toContain("x-prime-reader");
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
