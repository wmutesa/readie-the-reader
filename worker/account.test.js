import { afterEach, expect, it, vi } from "vitest";
import { handleAccount } from "./account.js";

const origin = "https://reader.example";
const env = {
  GITHUB_OAUTH_CLIENT_ID: "test-client",
  GITHUB_OAUTH_CLIENT_SECRET: "test-secret",
  READIE_SESSION_SECRET: "test-only-signing-secret-at-least-32-characters",
};
const request = (path, options) => new Request(origin + "/api/account" + path, options);

afterEach(() => vi.unstubAllGlobals());

it("keeps the local library usable with sign-in unconfigured", async () => {
  const response = await handleAccount(request(""), {});
  expect(await response.json()).toEqual({ enabled: false, user: null });
});

it("completes OAuth and reads the signed browser session", async () => {
  const start = await handleAccount(request("/sign-in"), env);
  const provider = new URL(start.headers.get("location"));
  const state = provider.searchParams.get("state");
  const browserCookie = start.headers.get("set-cookie").split(";")[0];
  expect(provider.searchParams.get("code_challenge_method")).toBe("S256");
  const providerFetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ access_token: "provider-token" }))
    .mockResolvedValueOnce(Response.json({ id: 42, login: "reader", name: "Reader" }));
  vi.stubGlobal("fetch", providerFetch);

  const returned = await handleAccount(request(`/callback?code=example&state=${state}`, { headers: { cookie: browserCookie } }), env);
  expect(returned.headers.get("location")).toBe("/app/");
  const session = returned.headers.getSetCookie().find((value) => value.startsWith("__Host-readie-session=")).split(";")[0];
  expect(session).not.toContain("provider-token");
  const status = await handleAccount(request("", { headers: { cookie: session } }), env);
  expect(await status.json()).toEqual({ enabled: true, user: { id: 42, name: "Reader" } });
  const logout = await handleAccount(request("/sign-out", { method: "POST", headers: { origin } }), env);
  expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
});
