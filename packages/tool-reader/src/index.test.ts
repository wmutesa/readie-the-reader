import { describe, expect, it } from "vitest";
import { PACKAGE_NAME } from "./index";

describe("@wrider/tool-reader", () => {
  it("loads", () => {
    expect(PACKAGE_NAME).toBe("@wrider/tool-reader");
  });
});
