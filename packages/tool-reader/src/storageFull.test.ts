import { beforeEach, describe, expect, it } from "vitest";
import { guardWrite, isQuotaError, resetStorageFullForTests, storageMessage } from "./storageFull";

describe("storage full", () => {
  beforeEach(() => resetStorageFullForTests());

  it("recognises the browser's quota error, however it is wrapped", () => {
    expect(isQuotaError(Object.assign(new Error("full"), { name: "QuotaExceededError" }))).toBe(true);
    expect(isQuotaError({ name: "DexieError", inner: { name: "QuotaExceededError" } })).toBe(true);
    expect(isQuotaError(new Error("The quota has been exceeded."))).toBe(true);
    expect(isQuotaError(new Error("Something else"))).toBe(false);
    expect(isQuotaError(null)).toBe(false);
  });

  it("a write that hits a full disk is skipped, not thrown, and the message says what to do", async () => {
    const saved = await guardWrite(() => Promise.reject(Object.assign(new Error("x"), { name: "QuotaExceededError" })));
    expect(saved).toBe(false);
    expect(storageMessage(Object.assign(new Error("x"), { name: "QuotaExceededError" }), "fallback")).toContain("storage on this device is full");
  });

  it("other errors are still thrown", async () => {
    await expect(guardWrite(() => Promise.reject(new Error("broken")))).rejects.toThrow("broken");
  });

  it("a saved write reports true, also after a full disk", async () => {
    await guardWrite(() => Promise.reject(Object.assign(new Error("x"), { name: "QuotaExceededError" })));
    expect(await guardWrite(() => Promise.resolve())).toBe(true);
  });
});

describe("near full", () => {
  it("warns from 80% and not before", async () => {
    const { isNearFull, NEAR_FULL } = await import("./storageFull");
    expect(NEAR_FULL).toBe(0.8);
    expect(isNearFull(0.79)).toBe(false);
    expect(isNearFull(0.8)).toBe(true);
    expect(isNearFull(null)).toBe(false);
  });
});
