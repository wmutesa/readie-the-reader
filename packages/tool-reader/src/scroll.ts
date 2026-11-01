import { TEXT_LAYER_CLASS } from "./selection";

/** Scrolls so that a page is at the top (or centred). */
export function scrollToPage(root: HTMLElement | null, page: number, block: ScrollLogicalPosition = "start") {
  root?.querySelector<HTMLElement>(`[data-page="${page}"]`)?.scrollIntoView({ block });
}

/** Scrolls to the exact text at a page offset and flashes it, so the reader sees where it is. */
export function scrollToOffset(root: HTMLElement | null, page: number, offset: number) {
  const layer = root?.querySelector<HTMLElement>(`[data-page="${page}"] .${TEXT_LAYER_CLASS}`);
  if (!layer) return;
  const spans = Array.from(layer.querySelectorAll<HTMLElement>("[data-start]"));
  const target = spans.find((s) => Number(s.dataset.start) <= offset && offset < Number(s.dataset.end)) ?? spans[0];
  if (!target) return scrollToPage(root, page, "center");
  target.scrollIntoView({ block: "center" });
  target.classList.add("rd-flash");
  setTimeout(() => target.classList.remove("rd-flash"), 1600);
}

/**
 * Brings the active search match into view. Far pages draw their marks only once they come near, so
 * first bring the match's page into view, then find the painted match.
 */
export function scrollToCurrentMatch(root: HTMLElement | null, page?: number, attempts = 30) {
  const el = root?.querySelector<HTMLElement>("[data-current-match]");
  if (el) return el.scrollIntoView({ block: "center" });
  if (page !== undefined && attempts === 30) scrollToPage(root, page, "center");
  if (attempts > 0) requestAnimationFrame(() => scrollToCurrentMatch(root, page, attempts - 1));
}

/**
 * The page under the middle of the window. Pages are in order, so a binary search over their
 * positions finds it in a dozen steps even in a 3,000-page document (no measuring every page).
 */
export function pageAtMiddle(root: HTMLElement | null, middle: number): number {
  if (!root) return 1;
  const pages = root.querySelectorAll<HTMLElement>("[data-page]");
  if (pages.length === 0) return 1;
  let lo = 0;
  let hi = pages.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pages[mid]!.getBoundingClientRect().bottom < middle) lo = mid + 1;
    else hi = mid;
  }
  return Number(pages[lo]!.dataset.page) || 1;
}
