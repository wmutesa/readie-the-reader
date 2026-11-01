import { useEffect, useRef, useState } from "react";
import type { LoadedPage } from "./types";

const THUMB_WIDTH = 96;

function Thumb({ loaded, number, active, marked, onSelect }: { loaded: LoadedPage; number: number; active: boolean; marked: boolean; onSelect(page: number): void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");

  useEffect(() => {
    const el = buttonRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry?.isIntersecting ?? false), { rootMargin: "400px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !near) return;
    const handle = loaded.page.render(canvas, THUMB_WIDTH / loaded.page.width); // sharp on Retina too
    handle.done.catch(() => undefined);
    return () => handle.cancel();
  }, [loaded, near]);

  return (
    <li>
      <button
        ref={buttonRef}
        type="button"
        className={active ? "rd-thumb rd-thumb--active" : "rd-thumb"}
        aria-label={`Go to page ${number}${marked ? ", has marks" : ""}`}
        aria-current={active ? "page" : undefined}
        onClick={() => onSelect(number)}
      >
        <span className="rd-thumb-frame">
          <canvas ref={canvasRef} style={{ aspectRatio: `${loaded.page.width} / ${loaded.page.height}` }} aria-hidden="true" />
          <span className="rd-thumb-number" aria-hidden="true">{number}</span>
          {marked && <span className="rd-thumb-dot" aria-hidden="true" />}
        </span>
      </button>
    </li>
  );
}

export type ThumbNumbers = "corner" | "circle" | "gradient";

/**
 * Small page previews down the left. The page number sits on the preview: plain in the bottom-left
 * corner ("corner"), in a round badge ("circle"), or on a soft shade from the bottom ("gradient"). A dot marks pages with marks.
 */
export function Thumbnails({ pages, currentPage, markedPages, onSelect, numbers = "corner" }: { pages: LoadedPage[]; currentPage: number; markedPages: ReadonlySet<number>; onSelect(page: number): void; numbers?: ThumbNumbers }) {
  return (
    <nav className={`rd-thumbs rd-thumbs--${numbers}`} aria-label="Page thumbnails">
      <ul>
        {pages.map((loaded, i) => (
          <Thumb key={i} loaded={loaded} number={i + 1} active={currentPage === i + 1} marked={markedPages.has(i + 1)} onSelect={onSelect} />
        ))}
      </ul>
    </nav>
  );
}
