import { describe, expect, it } from "vitest";
import { PACKAGE_NAME } from "./index";

describe("@wrider/pdf", () => {
  it("loads", () => {
    expect(PACKAGE_NAME).toBe("@wrider/pdf");
  });
});
