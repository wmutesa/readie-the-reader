import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Volume2, VolumeX } from "lucide-react";

/** One stop on the tour: what to point at (CSS selectors, the first visible one wins) and what to say. */
export interface TourStep {
  target?: string;
  title: string;
  body: string;
  /** The step that asks where notes are saved (desktop app only). */
  folder?: boolean;
}

/** Asked once, right after the intro, in the desktop app. It can be changed any time from ⋯ → Notes folder. */
export const FOLDER_STEP: TourStep = {
  title: "Where your notes are saved",
  body: "Choose a folder on this computer. Your notes go there as one PDF and/or Word file, and update as you type. You can change or stop this any time from More → Notes folder.",
  folder: true,
};

export const TOUR_STEPS: TourStep[] = [
  {
    title: "Welcome to Readie",
    body: "A private reader for PDFs and documents. Watch the short intro, then take the tour to see where everything is. Your files and notes stay on this device.",
  },
  {
    target: ".rd-segmented--tools, .rd-tool-picker",
    title: "Markup tools",
    body: "Select, highlight, underline, strike through, pen, marker and eraser. Keys V H U S P M E. Highlights sit under the ink, so the text stays crisp.",
  },
  { target: ".rd-toolbar-tools .rd-color-button", title: "Colors", body: "Eight colors in a light and a strong tone, plus black for lines and the pen." },
  {
    target: ".rd-pages",
    title: "Select any text",
    body: "Drag across words and a bar appears: highlight, underline, Note, Define a word, or Copy. The selection lands exactly on the letters you see.",
  },
  {
    target: '.rd-toolbar-end button[aria-label="Notes"]',
    title: "Notes, like a page",
    body: "Write your thoughts as you read. Note quotes the selected passage here with its page number. Everything saves as you type. The ? button in Notes shows how to take good notes, with a ready-made format.",
  },
  { target: ".rd-search, .rd-search-toggle", title: "Search", body: "Find words and phrases, even across line breaks. Shortcut: ⌘F (Ctrl+F)." },
  { target: '.rd-toolbar-end button[aria-label="Download"]', title: "Download", body: "Your notes as PDF, Word or for Google Docs — or the document with your marks drawn in." },
  { target: 'button[aria-label="Documents"]', title: "Your documents", body: "Switch between everything you have opened." },
  {
    target: 'button[aria-label="More"]',
    title: "More",
    body: "Open files and links (Word, web pages, images…), document info, light or dark mode, and this tour again.",
  },
];

/** The tour for this app: the desktop app also asks where notes go, right after the intro. */
export function tourSteps(desktop: boolean): TourStep[] {
  return desktop ? [TOUR_STEPS[0]!, FOLDER_STEP, ...TOUR_STEPS.slice(1)] : TOUR_STEPS;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The first element matching the selectors that is actually on screen. */
function findTarget(selectors: string): Box | null {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(selectors))) {
    const r = el.getBoundingClientRect();
    if (r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== "hidden") return { left: r.left, top: r.top, width: r.width, height: r.height };
  }
  return null;
}

const same = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height);
const CARD_WIDTH = 330;
const PAD = 6;

export interface TourProps {
  open: boolean;
  /** True when a document is open (the toolbar's tools only exist then). */
  hasDocument: boolean;
  onClose(): void;
  /** Opens the sample paper so the tour has something to point at. */
  onSample(): void;
  steps?: TourStep[];
  /** Opens the notes folder dialog (only used by the folder step). */
  onChooseFolder?(): void;
  /** The folder notes are saved to now, if one is chosen. */
  notesFolderPath?: string | null;
  /** Hides the card while another dialog (the notes folder) is open; the tour resumes where it was. */
  paused?: boolean;
}

/** A short guided tour for new users: a spotlight on each part of the reader, with a card that explains it. */
export function Tour({ open, hasDocument, onClose, onSample, steps = TOUR_STEPS, onChooseFolder, notesFolderPath, paused = false }: TourProps) {
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const step = steps[index]!;

  // Follow the target as the page lays out, scrolls or resizes.
  useEffect(() => {
    if (!open) return;
    let frame = 0;
    let last: Box | null = null;
    const tick = () => {
      const next = step.target ? findTarget(step.target) : null;
      if (!same(next, last)) {
        last = next;
        setBox(next);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [open, step]);

  useLayoutEffect(() => {
    if (open && !paused) cardRef.current?.focus();
  }, [open, index, paused]);

  if (!open || paused) return null;

  function finish() {
    setIndex(0);
    onClose();
  }

  /** The next stop whose part is on screen (parts can be folded away on small windows). */
  function go(direction: 1 | -1) {
    let i = index + direction;
    while (i > 0 && i < steps.length - 1 && steps[i]!.target && !findTarget(steps[i]!.target!)) i += direction;
    if (i < 0) return;
    if (i >= steps.length) return finish();
    setIndex(i);
  }

  const last = index === steps.length - 1;
  const spot = box && { left: box.left - PAD, top: box.top - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 };
  let cardStyle: React.CSSProperties;
  if (!spot) {
    cardStyle = { left: "50%", top: "50%", transform: "translate(-50%, -50%)" };
  } else {
    const width = Math.min(CARD_WIDTH, window.innerWidth - 24);
    const left = Math.max(12, Math.min(spot.left + spot.width / 2 - width / 2, window.innerWidth - width - 12));
    const below = spot.top + spot.height + 12;
    // A big target (the pages) gets the card inside it; others get it below, or above when there is no room.
    if (spot.height > window.innerHeight * 0.5) cardStyle = { left: Math.max(12, Math.min(spot.left + spot.width / 2 - width / 2, window.innerWidth - width - 12)), top: spot.top + 40, width };
    else if (below + 220 < window.innerHeight) cardStyle = { left, top: below, width };
    else cardStyle = { left, bottom: window.innerHeight - spot.top + 12, width };
  }

  return createPortal(
    <div className="rd-tour" role="presentation" onKeyDown={(e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        finish();
      } else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    }}>
      {spot ? (
        // Four dim panels around the spotlight (a huge box-shadow is not drawn by every browser).
        <div aria-hidden="true">
          <div className="rd-tour-dim" style={{ left: 0, top: 0, right: 0, height: Math.max(0, spot.top) }} />
          <div className="rd-tour-dim" style={{ left: 0, top: spot.top + spot.height, right: 0, bottom: 0 }} />
          <div className="rd-tour-dim" style={{ left: 0, top: spot.top, width: Math.max(0, spot.left), height: spot.height }} />
          <div className="rd-tour-dim" style={{ left: spot.left + spot.width, top: spot.top, right: 0, height: spot.height }} />
          <div className="rd-tour-spot" style={spot} />
        </div>
      ) : (
        <div className="rd-tour-dim" style={{ inset: 0 }} aria-hidden="true" />
      )}
      <div ref={cardRef} className={index === 0 ? "rd-tour-card rd-tour-card--welcome" : "rd-tour-card"} role="dialog" aria-modal="true" aria-label={`Tour: ${step.title}`} tabIndex={-1} style={cardStyle}>
        {index === 0 && (
          // The intro video, made from the app itself, with a calm music bed. It starts muted (browsers
          // only autoplay silent video); the button turns the sound on.
          <div className="rd-tour-media">
            <video
              ref={videoRef}
              className="rd-tour-video"
              src="/intro/intro.mp4"
              poster="/intro/intro-poster.webp"
              autoPlay
              muted
              playsInline
              controls
              preload="auto"
              aria-label="Intro video: a short walkthrough of Readie"
              onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
            />
            <button
              type="button"
              className="rd-sound"
              aria-pressed={!muted}
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                v.muted = !v.muted;
                if (!v.muted && v.paused) void v.play().catch(() => undefined);
              }}
            >
              {muted ? <VolumeX size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
              {muted ? "Sound on" : "Sound off"}
            </button>
          </div>
        )}
        <p className="rd-tour-count">{index === 0 ? "Intro" : `${index} of ${steps.length - 1}`}</p>
        <h2>{step.title}</h2>
        <p>{step.body}</p>
        {step.folder && onChooseFolder && (
          <div className="rd-tour-folder">
            <button type="button" className="rd-primary" onClick={onChooseFolder}>{notesFolderPath ? "Change folder…" : "Choose folder…"}</button>
            <p className="rd-tour-folder-path">{notesFolderPath ? `Saving to ${notesFolderPath}` : "No folder yet. Notes stay in the app until you choose one."}</p>
          </div>
        )}
        <div className="rd-tour-actions">
          {index === 0 ? (
            <>
              <button type="button" className="rd-tour-skip" onClick={finish}>Not now</button>
              {hasDocument ? (
                <button type="button" className="rd-primary" onClick={() => go(1)}>Take the tour</button>
              ) : (
                <button
                  type="button"
                  className="rd-primary"
                  onClick={() => {
                    onSample();
                    setIndex(1);
                  }}
                >
                  Take the tour with a sample paper
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className="rd-tour-skip" onClick={finish}>Skip</button>
              <span className="rd-tour-dots" aria-hidden="true">
                {steps.slice(1).map((s, i) => <span key={s.title} className={i + 1 === index ? "on" : undefined} />)}
              </span>
              <button type="button" onClick={() => go(-1)} disabled={index <= 1}>Back</button>
              <button type="button" className="rd-primary" onClick={() => (last ? finish() : go(1))}>{last ? "Done" : "Next"}</button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
