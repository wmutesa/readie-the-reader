// Steadier drag selection, the way PDF.js does it. The text layer is invisible text placed over the
// page, with empty space between lines. When the mouse moves over that empty space, browsers tend
// to jump the selection to the start of the page. An invisible "end of content" block placed right
// after the text being selected catches the mouse there instead, so the selection grows smoothly.
import { TEXT_LAYER_CLASS } from "./selection";

export const END_OF_CONTENT_CLASS = "rd-eoc";
const SELECTING_CLASS = "rd-selecting";

export function installSelectionHelper(root: HTMLElement): () => void {
  let previous: Range | null = null;

  const layers = () => Array.from(root.querySelectorAll<HTMLElement>(`.${TEXT_LAYER_CLASS}`));

  function onPointerDown(event: PointerEvent) {
    // A plain click starts afresh, also on empty paper (browsers keep the old selection when the
    // click lands on something unselectable, like the end-of-content block). Shift-click still extends.
    if (event.button === 0 && !event.shiftKey) document.getSelection()?.removeAllRanges();
    if (!(event.target instanceof Element) || !event.target.closest(`.${TEXT_LAYER_CLASS}`)) return;
    layers().forEach((layer) => layer.classList.add(SELECTING_CLASS));
  }

  function reset() {
    previous = null;
    layers().forEach((layer) => {
      layer.classList.remove(SELECTING_CLASS);
      const end = layer.querySelector(`:scope > .${END_OF_CONTENT_CLASS}`);
      if (end) layer.append(end);
    });
  }

  function onSelectionChange() {
    const selection = document.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    // Is the reader moving the start of the selection (dragging backwards) or its end?
    const movingStart =
      previous !== null &&
      (range.compareBoundaryPoints(Range.END_TO_END, previous) === 0 ||
        range.compareBoundaryPoints(Range.START_TO_END, previous) === 0);
    let anchor: Node | null = movingStart ? range.startContainer : range.endContainer;
    if (anchor.nodeType === Node.TEXT_NODE) anchor = anchor.parentNode;
    const span = anchor instanceof Element ? anchor.closest<HTMLElement>("[data-start]") : null;
    const layer = span?.parentElement;
    if (span && layer?.classList.contains(TEXT_LAYER_CLASS) && root.contains(layer)) {
      const end = layer.querySelector(`:scope > .${END_OF_CONTENT_CLASS}`);
      if (end) layer.insertBefore(end, movingStart ? span : span.nextSibling);
    }
    previous = range.cloneRange();
  }

  root.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointerup", reset);
  window.addEventListener("blur", reset);
  document.addEventListener("selectionchange", onSelectionChange);
  return () => {
    root.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointerup", reset);
    window.removeEventListener("blur", reset);
    document.removeEventListener("selectionchange", onSelectionChange);
  };
}
