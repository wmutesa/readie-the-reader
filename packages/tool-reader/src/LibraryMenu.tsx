import { useEffect, useRef, useState } from "react";
import { Download, FileCode2, FilePlus2, FileText, FileType2, FolderOpen, Globe, NotebookText, Search, Trash2, X } from "lucide-react";
import { LinkForm } from "./LinkForm";
import { ACCEPTED_FILES } from "./fileTypes";
import type { FileInfo } from "./useDocument";

export interface LibraryMenuProps {
  files: FileInfo[];
  activeId: string | null;
  activeName: string;
  onOpen(id: string): void;
  onImport(files: File[]): void;
  /** Opens a web link (a page, a PDF or a Word file). Used only before anything is open. */
  onOpenLink(url: string): void;
  /** Saves a document's PDF to the computer. */
  onDownload(id: string): void;
  /** Removes a document and everything written about it. */
  onRemove(id: string): void;
  onBackup(): void;
  onPortableExport(): void;
  onRestore(file: File): void;
  busy: boolean;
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
export function LibraryMenu({ files, activeId, activeName, onOpen, onImport, onOpenLink, onDownload, onRemove, onBackup, onPortableExport, onRestore, busy }: LibraryMenuProps) {
  const [open, setOpen] = useState(false);
  const [linking, setLinking] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);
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
      multiple
      className="rd-hidden-input"
      aria-label="Import PDF"
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        if (files.length) onImport(files);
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
        {input}
        <button type="button" className="rd-open" disabled={busy || files.length > 0} onClick={() => backupRef.current?.click()}>
          Restore library backup
        </button>
        <input
          ref={backupRef}
          type="file"
          accept=".readie-backup"
          className="rd-hidden-input"
          aria-label="Choose a Readie library backup"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onRestore(file);
            e.target.value = "";
          }}
        />
        {linking && <LinkForm autoFocus showTabShortcut onOpen={onOpenLink} />}
      </div>
    );
  }

  const needle = (query ?? "").trim().toLowerCase();
  const counts = new Map<string, number>();
  const versions = new Map<string, number>();
  for (const file of [...files].reverse()) {
    const version = (counts.get(file.name) ?? 0) + 1;
    counts.set(file.name, version);
    versions.set(file.id, version);
  }
  const shown = needle ? files.filter((f) => f.name.toLowerCase().includes(needle)) : files;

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
          setQuery(null);
          setConfirming(null);
          setOpen((v) => !v);
        }}
      >
        <FolderOpen size={17} aria-hidden="true" />
      </button>
      {open && (
        <div className="rd-menu rd-docs" role="menu" aria-label="Documents">
          <div className="rd-docs-head">
            {query === null ? (
              <>
                <p className="rd-pop-label">Documents</p>
                <button type="button" className="rd-icon rd-docs-search" aria-label="Search documents" title="Search documents" onClick={() => setQuery("")}>
                  <Search size={15} aria-hidden="true" />
                </button>
              </>
            ) : (
              <label className="rd-docs-find">
                <Search size={14} aria-hidden="true" />
                <input
                  type="search"
                  autoFocus
                  aria-label="Search documents"
                  placeholder="Search documents"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      e.stopPropagation();
                      setQuery(null);
                    }
                  }}
                />
                <button type="button" className="rd-icon rd-icon--small" aria-label="Close search" onClick={() => setQuery(null)}>
                  <X size={13} aria-hidden="true" />
                </button>
              </label>
            )}
          </div>
          <button type="button" role="menuitem" disabled={busy} onClick={item(onBackup)}>
            <Download size={15} aria-hidden="true" /> Download library backup
          </button>
          <button type="button" role="menuitem" disabled={busy} onClick={item(onPortableExport)}>
            <Download size={15} aria-hidden="true" /> Download library as ZIP
          </button>
          {shown.map((f) => (
            <div key={f.id} className="rd-doc-row">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={f.id === activeId}
                title={f.name}
                className="rd-doc-open"
                onClick={item(() => f.id !== activeId && onOpen(f.id))}
              >
                <span className="rd-doc-icon" aria-hidden="true">{docIcon(f.sourceType)}</span>
                <span className="rd-doc-text">
                  <span className="rd-menu-name">{f.name}</span>
                  <span className="rd-doc-meta">
                    {docMeta(f)}{(counts.get(f.name) ?? 0) > 1 ? ` · Copy ${versions.get(f.id)}` : ""}
                  </span>
                </span>
              </button>
              <span className="rd-doc-actions">
                <button type="button" className="rd-icon rd-icon--small" aria-label={`Download ${f.name}`} title="Download PDF" onClick={() => onDownload(f.id)}>
                  <Download size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={confirming === f.id ? "rd-icon rd-icon--small rd-doc-delete rd-doc-delete--sure" : "rd-icon rd-icon--small rd-doc-delete"}
                  aria-label={confirming === f.id ? `Click again to delete ${f.name} and its notes` : `Delete ${f.name}`}
                  title={confirming === f.id ? "Click again to delete it and its notes" : "Delete"}
                  onClick={() => {
                    if (confirming !== f.id) return setConfirming(f.id);
                    setConfirming(null);
                    onRemove(f.id);
                  }}
                  onBlur={() => setConfirming((c) => (c === f.id ? null : c))}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </span>
            </div>
          ))}
          {shown.length === 0 && <p className="rd-docs-empty">No documents match “{query}”.</p>}
        </div>
      )}
    </div>
  );
}
