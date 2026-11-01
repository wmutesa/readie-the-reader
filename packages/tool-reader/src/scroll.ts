/** Scrolls so that a page is at the top (or centred). */
export function scrollToPage(root: HTMLElement | null, page: number, block: ScrollLogicalPosition = "start") {
  root?.querySelector<HTMLElement>(`[data-page="${page}"]`)?.scrollIntoView({ block });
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
