// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { notesFileNames, readNotesFolder, writeNotesFolder } from "./notesFolder";
import { combinedBlocks } from "./notesDoc";

describe("notes folder settings", () => {
  beforeEach(() => localStorage.clear());

  it("remembers the folder and formats, and ignores anything that is not a valid setting", () => {
    expect(readNotesFolder()).toBeNull();
    writeNotesFolder({ path: "/Users/me/Notes", formats: ["pdf", "docx"] });
    expect(readNotesFolder()).toEqual({ path: "/Users/me/Notes", formats: ["pdf", "docx"] });
    localStorage.setItem("prime-reader:notes-folder", JSON.stringify({ path: 3, formats: ["txt"] }));
    expect(readNotesFolder()).toBeNull();
    writeNotesFolder(null);
    expect(readNotesFolder()).toBeNull();
  });

  it("names the files one per format", () => {
    expect(notesFileNames(["pdf", "docx"])).toEqual(["Readie notes.pdf", "Readie notes.docx"]);
  });
});

describe("combined notes", () => {
  const doc = (fileName: string, notebook: string) => ({ fileName, notebook, highlights: [], summaries: [], dark: false });

  it("puts each document's notes under its name, in order, and skips documents without notes", () => {
    const blocks = combinedBlocks([doc("Energy loss.pdf", "A thought."), doc("Empty.pdf", ""), doc("Lab report.docx", "- a point")]);
    const titles = blocks.filter((b) => b.kind === "heading" && b.level === 1).map((b) => (b.kind === "heading" ? b.text : ""));
    expect(titles).toEqual(["Energy loss", "Lab report"]);
    expect(blocks.some((b) => b.kind === "paragraph" && b.text === "A thought.")).toBe(true);
    expect(blocks.some((b) => b.kind === "item" && b.text === "a point")).toBe(true);
  });

  it("is empty when no document has notes", () => {
    expect(combinedBlocks([doc("A.pdf", ""), doc("B.pdf", "")])).toEqual([]);
  });
});
