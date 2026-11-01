import { describe, expect, it } from "vitest";
import { paperName } from "./Toolbar";

describe("paperName", () => {
  it("names common paper sizes either way round", () => {
    expect(paperName(612, 792)).toBe("US Letter");
    expect(paperName(842, 595)).toBe("A4");
    expect(paperName(500, 500)).toBeUndefined();
  });
});
