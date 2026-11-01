import { useEffect, useRef, useState } from "react";
import { Check, FileCode2, FilePlus2, FileText, FileType2, FolderOpen, Globe, NotebookText } from "lucide-react";
import { LinkForm } from "./LinkForm";
import { ACCEPTED_FILES } from "./convert";
import type { FileInfo } from "./useDocument";

export interface LibraryMenuProps {
  files: FileInfo[];
  activeId: string | null;
  activeName: string;
  onOpen(id: string): void;
  onImport(file: File): void;
  /** Opens a web link (a page, a PDF or a Word file). Used only before anything is open. */
  onOpenLink(url: string): void;
}

const KIND: Record<string, string> = { pdf: "PDF", docx: "Word", web: "Web page", html: "HTML", markdown: "Markdown", text: "Text", image: "Picture" };

function docIcon(type?: string) {
  if (type === "web") return <Globe size={16} />;
  if (type === "docx") return <FileType2 size={16} />;
  if (type === "html") return <FileCode2 size={16} />;
  if (type === "markdown" || type === "text") return <NotebookText size={16} />;
  return <FileText size={16} />;
}

/** "PDF · 12 pages · 3 Nov" */
function docMeta(f: FileInfo): string {
  const parts = [KIND[f.sourceType ?? "pdf"] ?? "PDF"];
  if (f.pageCount) parts.push(`${f.pageCount} ${f.pageCount === 1 ? "page" : "pages"}`);
  parts.push(new Date(f.addedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" }));
  return parts.join(" · ");
}

/** The folder button: the list of saved documents, to switch between them. (Open, info and remove are in the ⋯ menu.) */
export function LibraryMenu({ files, activeId, activeName, onOpen, onImport, onOpenLink }: LibraryMenuProps) {
  const [open, setOpen] = useState(false);
  const [linking, setLinking] = useState(false);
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
          setOpen((v) => !v);
        }}
      >
        <FolderOpen size={17} aria-hidden="true" />
      </button>
      {open && (
        <div className="rd-menu" role="menu" aria-label="Documents">
          <p className="rd-pop-label">Documents</p>
          {files.map((f) => (
            <button
              key={f.id}
              type="button"
              role="menuitemradio"
              aria-checked={f.id === activeId}
              title={f.name}
              onClick={item(() => f.id !== activeId && onOpen(f.id))}
            >
              <span className="rd-doc-icon" aria-hidden="true">{docIcon(f.sourceType)}</span>
              <span className="rd-doc-text">
                <span className="rd-menu-name">{f.name}</span>
                <span className="rd-doc-meta">{docMeta(f)}</span>
              </span>
              <span className="rd-menu-check rd-doc-check">{f.id === activeId && <Check size={14} aria-hidden="true" />}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
