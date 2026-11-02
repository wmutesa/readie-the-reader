import { describe, expect, it } from "vitest";
import { isDesktop, joinPath } from "./index";

describe("desktop", () => {
  it("is off in a browser, so the reader offers no desktop-only features there", () => {
    expect(isDesktop()).toBe(false);
  });

  it("joins a folder and a file name with the folder's separator", () => {
    expect(joinPath("/Users/me/Notes", "Readie notes.docx")).toBe("/Users/me/Notes/Readie notes.docx");
    expect(joinPath("/Users/me/Notes/", "Readie notes.pdf")).toBe("/Users/me/Notes/Readie notes.pdf");
    expect(joinPath("C:\\Users\\me\\Notes", "Readie notes.docx")).toBe("C:\\Users\\me\\Notes\\Readie notes.docx");
    expect(joinPath("C:\\Users\\me\\Notes\\", "Readie notes.pdf")).toBe("C:\\Users\\me\\Notes\\Readie notes.pdf");
  });
});
