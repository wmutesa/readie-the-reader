import { useEffect, useRef, useState } from "react";
import { Check, FilePlus2, FolderOpen, Globe, Info, Trash2 } from "lucide-react";
import { ACCEPTED_FILES } from "./convert";
import type { FileInfo } from "./useDocument";

export interface LibraryMenuProps {
  files: FileInfo[];
  activeId: string | null;
  activeName: string;
  onOpen(id: string): void;
  onImport(file: File): void;
  onRemove(id: string): void;
  /** Opens a web link (a page, a PDF or an image). */
  onOpenLink(url: string): void;
  /** Document info for the open document, supplied by the viewer. */
  onInfo?(): void;
}

/** A small form for a web address. */
function LinkForm({ onOpen, autoFocus }: { onOpen(url: string): void; autoFocus?: boolean }) {
  const [url, setUrl] = useState("");
  return (
    <form
      className="rd-link-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (url.trim()) onOpen(url.trim());
      }}
    >
      <Globe size={14} aria-hidden="true" />
      <input type="text" inputMode="url" aria-label="Web link" placeholder="Paste a link: https://…" value={url} autoFocus={autoFocus} onChange={(e) => setUrl(e.target.value)} />
      <button type="submit" className="rd-primary" disabled={url.trim() === ""}>Open</button>
    </form>
  );
}

/** The Documents menu: switch PDFs, import one, see its info, download its notes, or remove it. */
export function LibraryMenu({ files, activeId, activeName, onOpen, onImport, onRemove, onOpenLink, onInfo }: LibraryMenuProps) {
  const [open, setOpen] = useState(false);
  const [linking, setLinking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // used up here: does not also switch the tool back to Select
      setOpen(false);
    };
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
      accept={ACCEPTED_FILES}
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
      <div className="rd-library rd-library--start" ref={rootRef}>
        <button type="button" className="rd-primary rd-open" onClick={() => inputRef.current?.click()}>
          <FilePlus2 size={15} aria-hidden="true" /> Open file
        </button>
        <button type="button" className="rd-open" aria-expanded={linking} onClick={() => setLinking((v) => !v)}>
          <Globe size={15} aria-hidden="true" /> Open link
        </button>
        {linking && <LinkForm autoFocus onOpen={onOpenLink} />}
        {input}
      </div>
    );
  }

  const item = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <div className="rd-library" ref={rootRef}>
      <button
        type="button"
        className="rd-icon"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Documents"
        title={`Documents (${activeName})`}
        onClick={() => {
          setConfirming(false);
          setLinking(false);
          setOpen((v) => !v);
        }}
      >
        <FolderOpen size={17} aria-hidden="true" />
      </button>
      {input}
      {open && (
        <div className="rd-menu" role="menu" aria-label="Documents">
          <p className="rd-menu-heading" title={activeName}>{activeName}</p>
          {onInfo && (
            <button type="button" role="menuitem" onClick={item(onInfo)}>
              <span className="rd-menu-check"><Info size={14} aria-hidden="true" /></span>
              Document info
            </button>
          )}
          <div className="rd-menu-sep" role="separator" />
          {files.map((f) => (
            <button
              key={f.id}
              type="button"
              role="menuitemradio"
              aria-checked={f.id === activeId}
              onClick={item(() => f.id !== activeId && onOpen(f.id))}
            >
              <span className="rd-menu-check">{f.id === activeId && <Check size={14} aria-hidden="true" />}</span>
              {f.name}
            </button>
          ))}
          <div className="rd-menu-sep" role="separator" />
          <button type="button" role="menuitem" onClick={() => inputRef.current?.click()}>
            <span className="rd-menu-check"><FilePlus2 size={14} aria-hidden="true" /></span>
            Open file… (PDF, Word, HTML, text, image)
          </button>
          <button type="button" role="menuitem" aria-expanded={linking} onClick={() => setLinking((v) => !v)}>
            <span className="rd-menu-check"><Globe size={14} aria-hidden="true" /></span>
            Open link…
          </button>
          {linking && (
            <LinkForm
              autoFocus
              onOpen={(url) => {
                setOpen(false);
                setLinking(false);
                onOpenLink(url);
              }}
            />
          )}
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
