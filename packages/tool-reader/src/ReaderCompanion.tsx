import { ArrowUpRight, GitFork, Highlighter } from "lucide-react";
import type { HighlightRecord, ResearchRecord } from "@readie/storage";
import { fillColor, INK_COLORS } from "./colors";

export type CompanionView = "Notes" | "Annotations" | "Research";

interface Props {
  view: Exclude<CompanionView, "Notes">;
  highlights: HighlightRecord[];
  drawingPages: number[];
  research?: ResearchRecord;
  onPage(page: number): void;
  onInspect(): void;
}

export function ReaderCompanion({ view, highlights, drawingPages, research, onPage, onInspect }: Props) {
  if (view === "Annotations") {
    const ordered = [...highlights].sort((a, b) => a.page - b.page || a.start - b.start);
    return (
      <div className="rd-companion-content">
        {ordered.length === 0 && drawingPages.length === 0 && <p>Highlights, underlines, and ink will appear here.</p>}
        {!!ordered.length && (
          <ul className="rd-companion-list">
            {ordered.map((mark) => (
              <li key={mark.id}>
                <button type="button" onClick={() => onPage(mark.page)}>
                  <span className="rd-companion-item-meta" style={{ "--mark-color": INK_COLORS[mark.color] } as React.CSSProperties}>
                    <Highlighter size={14} aria-hidden="true" style={{ background: fillColor(mark.color, "light") }} />
                    Page {mark.page} · {mark.style === "underline" ? "Underline" : mark.style === "strike" ? "Strike-through" : "Highlight"}
                  </span>
                  <span>{mark.quote || "Marked passage"}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!!drawingPages.length && (
          <div className="rd-companion-ink">
            <h3>Ink on pages</h3>
            {drawingPages.map((number) => <button key={number} type="button" onClick={() => onPage(number)}>Page {number}</button>)}
          </div>
        )}
      </div>
    );
  }

  const passages = research?.passages ?? [];
  const passageById = new Map(passages.map((passage) => [passage.id, passage]));
  return (
    <div className="rd-companion-content">
      <div className="rd-companion-overview">
        <span className="rd-companion-status">{research?.status ?? "To read"}</span>
        <button type="button" onClick={onInspect}>Open inspector <ArrowUpRight size={14} aria-hidden="true" /></button>
      </div>
      {!passages.length && <p>Select text on a page and choose Connect to save your first passage.</p>}
      {!!research?.connections.length && (
        <section aria-label="Connections">
          <h3>Connections</h3>
          <ul className="rd-companion-list">
            {research.connections.map((connection) => {
              const from = passageById.get(connection.from);
              const to = passageById.get(connection.to);
              if (!from || !to) return null;
              return (
                <li key={connection.id} className={`rd-companion-connection rd-edge-${connection.color}`}>
                  <span><GitFork size={14} aria-hidden="true" /> {connection.marker && `${connection.marker} `}{connection.relation}</span>
                  <button type="button" onClick={() => onPage(from.page)} title={from.quote}>From page {from.page}</button>
                  <button type="button" onClick={() => onPage(to.page)} title={to.quote}>To page {to.page}</button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {!!passages.length && (
        <section aria-label="Saved passages">
          <h3>Saved passages</h3>
          <ul className="rd-companion-list">
            {passages.map((passage) => (
              <li key={passage.id}>
                <button type="button" onClick={() => onPage(passage.page)}>
                  <span className="rd-companion-item-meta">Page {passage.page}</span>
                  <span>{passage.quote}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
