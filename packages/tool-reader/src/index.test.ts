import { describe, expect, it } from "vitest";
import { PACKAGE_NAME } from "./index";

describe("@readie/tool-reader", () => {
  it("loads", () => {
    expect(PACKAGE_NAME).toBe("@readie/tool-reader");
  });
});
