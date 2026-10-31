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

/** Brings the active search match into view. The match is painted a moment after it is chosen, so look for it a few times. */
export function scrollToCurrentMatch(root: HTMLElement | null, attempts = 12) {
  const el = root?.querySelector<HTMLElement>("[data-current-match]");
  if (el) return el.scrollIntoView({ block: "center" });
  if (attempts > 0) requestAnimationFrame(() => scrollToCurrentMatch(root, attempts - 1));
}

/** The page under the middle of the window. */
export function pageAtMiddle(root: HTMLElement | null, middle: number): number {
  let best = 1;
  let bestDistance = Infinity;
  root?.querySelectorAll<HTMLElement>("[data-page]").forEach((el) => {
    const r = el.getBoundingClientRect();
    const distance = r.top <= middle && r.bottom >= middle ? 0 : Math.min(Math.abs(r.top - middle), Math.abs(r.bottom - middle));
    if (distance < bestDistance) {
      bestDistance = distance;
      best = Number(el.dataset.page);
    }
  });
  return best;
}
