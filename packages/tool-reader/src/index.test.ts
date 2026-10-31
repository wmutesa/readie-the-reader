import { describe, expect, it } from "vitest";
import { PACKAGE_NAME } from "./index";

describe("@prime/tool-reader", () => {
  it("loads", () => {
    expect(PACKAGE_NAME).toBe("@prime/tool-reader");
  });
});
