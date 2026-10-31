import { describe, expect, it, vi } from "vitest";
import { AiError, createAiClient } from "./ai";

function fakeFetch(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

describe("createAiClient", () => {
  it("posts to our own server only, with the app id", async () => {
    const fetch = fakeFetch(200, { output: "ok", provider: "anthropic" });
    const ai = createAiClient({ appId: "teach", fetch });
    await ai.ask("health-ping", {});
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/ai/health-ping");
    expect(JSON.parse(init.body as string)).toMatchObject({ appId: "teach", input: {} });
  });

  it("refuses Journal content before sending anything", async () => {
    const fetch = fakeFetch(200, {});
    await expect(
      createAiClient({ appId: "wrider", fetch }).ask("term-check", { text: "x" }, { source: "journal" }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(createAiClient({ appId: "journal", fetch }).ask("health-ping", {})).rejects.toBeInstanceOf(
      AiError,
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("turns server errors into AiError with the attempts", async () => {
    const attempts = [{ provider: "anthropic", model: "m", ok: false, error: "timeout", latencyMs: 5 }];
    const ai = createAiClient({ appId: "teach", fetch: fakeFetch(503, { error: "all_providers_failed", attempts }) });
    await expect(ai.ask("health-ping", {})).rejects.toMatchObject({
      status: 503,
      code: "all_providers_failed",
      attempts,
    });
  });
});
