import { useEffect, useRef } from "react";
import { ArrowDownToLine, ChevronUp, HardDrive, TriangleAlert } from "lucide-react";
import { usePopover } from "./popover";

interface ReaderFooterProps {
  page: number;
  pageCount: number;
  savingNotes: boolean;
  temporary: boolean;
  storageFull: boolean;
  onBackup?(): void;
  onPage(page: number): void;
}

export function ReaderFooter({ page, pageCount, savingNotes, temporary, storageFull, onBackup, onPage }: ReaderFooterProps) {
  const { open, setOpen, ref } = usePopover();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      input.current?.focus();
      input.current?.select();
    }
  }, [open]);

  return (
    <footer className="rd-reader-footer" aria-label="Reading status">
      <div className="rd-footer-position" ref={ref}>
        <button ref={trigger} type="button" aria-expanded={open} aria-label={`Go to page, currently ${page} of ${pageCount}`} onClick={() => setOpen(!open)}>
          <span>Page <strong>{page}</strong> of {pageCount}</span>
          <ChevronUp size={13} aria-hidden="true" />
        </button>
        <progress aria-label="Position in document" value={page} max={pageCount} />
        {open && (
          <form className="rd-popover rd-footer-jump" onSubmit={(event) => {
            event.preventDefault();
            const next = input.current?.valueAsNumber;
            if (next === undefined || !Number.isInteger(next) || next < 1 || next > pageCount) return;
            onPage(next);
            setOpen(false);
            trigger.current?.focus();
          }} onKeyDown={(event) => {
            if (event.key === "Escape") trigger.current?.focus();
          }}>
            <input ref={input} type="number" inputMode="numeric" min={1} max={pageCount} required defaultValue={page} aria-label="Page to go to" />
            <button type="submit" className="rd-primary">Go</button>
          </form>
        )}
      </div>
      <div className="rd-footer-storage">
        <span role="status">
          {temporary || storageFull ? <TriangleAlert size={14} aria-hidden="true" /> : <HardDrive size={14} aria-hidden="true" />}
          {storageFull ? "Storage full" : temporary ? "Temporary session" : savingNotes ? "Saving notes…" : "Local library"}
        </span>
        {(temporary || storageFull) && onBackup && (
          <button type="button" onClick={onBackup} aria-label="Download library backup">
            <ArrowDownToLine size={14} aria-hidden="true" /> <span>Back up</span>
          </button>
        )}
      </div>
    </footer>
  );
}
