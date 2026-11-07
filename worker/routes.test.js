import { describe, expect, it } from "vitest";
import worker from "./index.js";

// A stand-in for the static assets: paths listed in `files` exist; anything else is a 404.
function env(files) {
  const seen = [];
  return {
    seen,
    ASSETS: {
      fetch(request) {
        const path = new URL(request.url).pathname;
        seen.push(path);
        return Promise.resolve(files.includes(path) ? new Response(`file ${path}`, { status: 200 }) : new Response("nope", { status: 404 }));
      },
    },
  };
}
const get = (path) => new Request(`https://readie.example${path}`);

describe("routes", () => {
  it("the home page and other site files come from the assets", async () => {
    const e = env(["/index.html", "/404.html"]);
    expect(await (await worker.fetch(get("/index.html"), e)).text()).toBe("file /index.html");
    expect(e.seen).toEqual(["/index.html"]);
  });

  it("a file under /app is served as it is", async () => {
    const e = env(["/app/index.html", "/app/manifest.webmanifest"]);
    const res = await worker.fetch(get("/app/manifest.webmanifest"), e);
    expect(await res.text()).toBe("file /app/manifest.webmanifest");
  });

  it("/app and any other address under /app open the app's page", async () => {
    const e = env(["/app/index.html"]);
    expect(await (await worker.fetch(get("/app"), e)).text()).toBe("file /app/index.html");
    expect(await (await worker.fetch(get("/app/"), e)).text()).toBe("file /app/index.html");
    expect(await (await worker.fetch(get("/app/some/deep/link"), e)).text()).toBe("file /app/index.html");
  });

  it("unknown addresses outside /app are not the app's page", async () => {
    const e = env(["/index.html", "/app/index.html"]);
    const res = await worker.fetch(get("/nothing-here"), e);
    expect(res.status).toBe(404);
  });
});
