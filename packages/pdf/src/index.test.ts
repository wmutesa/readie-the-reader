import { describe, expect, it } from "vitest";
import { PACKAGE_NAME } from "./index";

describe("@prime/pdf", () => {
  it("loads", () => {
    expect(PACKAGE_NAME).toBe("@prime/pdf");
  });
});
