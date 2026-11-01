import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, FilePlus2, Trash2 } from "lucide-react";
import type { FileInfo } from "./useDocument";

export interface LibraryMenuProps {
  files: FileInfo[];
  activeId: string | null;
  activeName: string;
  pageCount: number;
  onOpen(id: string): void;
  onImport(file: File): void;
  onRemove(id: string): void;
}

/** The document title, like Preview's: click it to switch PDFs, import one, or remove the open one. */
export function LibraryMenu({ files, activeId, activeName, pageCount, onOpen, onImport, onRemove }: LibraryMenuProps) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="application/pdf"
      className="rd-hidden-input"
      aria-label="Import PDF"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) onImport(file);
        e.target.value = "";
        setOpen(false);
      }}
    />
  );

  if (!activeId) {
    return (
      <div className="rd-library" ref={rootRef}>
        <button type="button" className="rd-primary rd-open" onClick={() => inputRef.current?.click()}>
          <FilePlus2 size={15} aria-hidden="true" /> Open PDF
        </button>
        {input}
      </div>
    );
  }

  return (
    <div className="rd-library" ref={rootRef}>
      <button
        type="button"
        className="rd-title"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Document: ${activeName}. Switch, import or remove`}
        onClick={() => {
          setConfirming(false);
          setOpen((v) => !v);
        }}
      >
        <span className="rd-title-name">{activeName}</span>
        <span className="rd-title-sub">{pageCount} {pageCount === 1 ? "page" : "pages"}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {input}
      {open && (
        <div className="rd-menu" role="menu" aria-label="Documents">
          {files.map((f) => (
            <button
              key={f.id}
              type="button"
              role="menuitemradio"
              aria-checked={f.id === activeId}
              onClick={() => {
                setOpen(false);
                if (f.id !== activeId) onOpen(f.id);
              }}
            >
              <span className="rd-menu-check">{f.id === activeId && <Check size={14} aria-hidden="true" />}</span>
              {f.name}
            </button>
          ))}
          <div className="rd-menu-sep" role="separator" />
          <button type="button" role="menuitem" onClick={() => inputRef.current?.click()}>
            <span className="rd-menu-check"><FilePlus2 size={14} aria-hidden="true" /></span>
            Import PDF…
          </button>
          <button
            type="button"
            role="menuitem"
            className={confirming ? "rd-danger" : undefined}
            onClick={() => {
              if (!confirming) return setConfirming(true);
              setOpen(false);
              setConfirming(false);
              onRemove(activeId);
            }}
          >
            <span className="rd-menu-check"><Trash2 size={14} aria-hidden="true" /></span>
            {confirming ? `Click again to remove “${activeName}” and its notes` : "Remove this PDF…"}
          </button>
        </div>
      )}
    </div>
  );
}
