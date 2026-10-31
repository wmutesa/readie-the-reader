// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { rectsForRange, selectionToPieces } from "./selection";

// Builds a page like the Reader does: two lines, one text item per span.
function buildPage(): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = `
    <div class="rd-page" data-page="2">
      <div class="rd-textlayer">
        <span data-start="0" data-end="4">The </span><span data-start="4" data-end="15">quick brown</span>
        <span data-start="17" data-end="20">fox</span>
      </div>
    </div>
    <div class="rd-page" data-page="3">
      <div class="rd-textlayer"><span data-start="0" data-end="12">Second page</span></div>
    </div>`;
  document.body.appendChild(root);
  return root;
}

function select(startNode: Node, startOffset: number, endNode: Node, endOffset: number) {
  const selection = window.getSelection()!;
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  selection.removeAllRanges();
  selection.addRange(range);
  return selection;
}

describe("selectionToPieces", () => {
  let root: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = "";
    root = buildPage();
  });

  it("maps a selection inside one span to exact offsets", () => {
    const first = root.querySelector("span[data-start='4']")!.firstChild!; // "quick brown"
    const selection = select(first, 6, first, 11); // "brown"
    expect(selectionToPieces(root, selection)).toEqual([{ page: 2, start: 10, end: 15 }]);
  });

  it("maps a selection that starts in one span and ends in another", () => {
    const a = root.querySelector("span[data-start='0']")!.firstChild!; // "The "
    const b = root.querySelector("span[data-start='17']")!.firstChild!; // "fox"
    const selection = select(a, 1, b, 2);
    expect(selectionToPieces(root, selection)).toEqual([{ page: 2, start: 1, end: 19 }]);
  });

  it("returns one piece per page for a selection that crosses pages", () => {
    const a = root.querySelector("span[data-start='17']")!.firstChild!; // "fox" on page 2
    const b = root.querySelector("span[data-start='0'][data-end='12']")!.firstChild!; // page 3
    const selection = select(a, 0, b, 6);
    expect(selectionToPieces(root, selection)).toEqual([
      { page: 2, start: 17, end: 20 },
      { page: 3, start: 0, end: 6 },
    ]);
  });

  it("returns nothing for a collapsed selection", () => {
    const a = root.querySelector("span[data-start='0']")!.firstChild!;
    expect(selectionToPieces(root, select(a, 2, a, 2))).toEqual([]);
  });
});

describe("rectsForRange", () => {
  it("asks the DOM for rectangles only over the requested characters", () => {
    const root = buildPage();
    const layer = root.querySelector<HTMLElement>(".rd-textlayer")!;
    // jsdom has no layout, so count calls by stubbing getClientRects on created ranges.
    const original = Range.prototype.getClientRects;
    const seen: string[] = [];
    Range.prototype.getClientRects = function () {
      seen.push(this.toString());
      return [] as unknown as DOMRectList;
    };
    try {
      rectsForRange(layer, 10, 15);
    } finally {
      Range.prototype.getClientRects = original;
    }
    expect(seen).toEqual(["brown"]);
  });
});
