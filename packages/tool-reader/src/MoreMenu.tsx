import { useRef, useState } from "react";
import { Check, Columns2, Compass, Download, Ellipsis, FilePlus2, Globe, Info, Monitor, Moon, Search, Sun, Trash2, FolderOpen, ZoomIn, ZoomOut } from "lucide-react";
import { ACCEPTED_FILES } from "./fileTypes";
import { LinkForm } from "./LinkForm";
import { usePopover } from "./popover";
import { isDesktop } from "@readie/desktop";

export type Theme = "light" | "dark" | "system";

export type ExportFormat = "annotated" | "original" | "notes-pdf" | "notes-word" | "notes-gdocs" | "notes-markdown";

/** The main export formats, everywhere in the app: PDF, Word and Google Docs. */
export const EXPORTS: { format: ExportFormat; label: string; hint: string }[] = [
  { format: "notes-pdf", label: "Notes as PDF", hint: "Your notes, summaries and marked passages" },
  { format: "notes-word", label: "Notes as Word (.docx)", hint: "Opens in Word, Pages and LibreOffice" },
  { format: "notes-gdocs", label: "Notes for Google Docs", hint: "A .docx file: upload it to Google Drive and open it with Google Docs" },
  { format: "notes-markdown", label: "Notes as Markdown", hint: "Portable notes and a report of your saved connections" },
  { format: "annotated", label: "Document as PDF, with my marks", hint: "Highlights, lines, pen and marker drawn in; notes at the end" },
  { format: "original", label: "Document as PDF, as imported", hint: "Without any marks" },
];

export interface FileActions {
  /** The open document's name, or null when nothing is open. */
  name: string | null;
  onImport(files: File[]): void;
  onOpenLink(url: string): void;
  onInfo(): void;
  onRemove(): void;
}

/** On phones the reading controls that do not fit the top bar live here. */
export interface PhoneControls {
  textView?: boolean;
  view: "single" | "two";
  onView(view: "single" | "two"): void;
  onZoomIn(): void;
  onZoomOut(): void;
  onFit(): void;
  onFind(): void;
}

export interface MoreMenuProps {
  file: FileActions;
  onBackup?(): void;
  /** Shown only on phone-sized screens (where the top bar hides these controls). */
  phone?: PhoneControls;
  theme: Theme;
  onTheme(theme: Theme): void;
  onTour(): void;
  /** Desktop app only: choose a folder for the notes. */
  onNotesFolder?(): void;
  /** Shown in this menu only when the toolbar is too narrow to show them itself. */
  onExport?(format: ExportFormat): void;
}

/** The ⋯ menu: open a file or link, document info, remove, appearance — and, on small screens, Download. */
export function MoreMenu({ file, onBackup, phone, theme, onTheme, onTour, onNotesFolder, onExport }: MoreMenuProps) {
  const { open, setOpen, ref } = usePopover();
  const [linking, setLinking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const item = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  const themes: { value: Theme; label: string; icon: React.ReactNode }[] = [
    { value: "light", label: "Light", icon: <Sun size={14} aria-hidden="true" /> },
    { value: "dark", label: "Dark", icon: <Moon size={14} aria-hidden="true" /> },
    { value: "system", label: "Same as system", icon: <Monitor size={14} aria-hidden="true" /> },
  ];

  return (
    <div className="rd-popover-anchor" ref={ref}>
      <button
        type="button"
        className="rd-icon"
        aria-label="More"
        title="Open, document, appearance"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setLinking(false);
          setConfirming(false);
          setOpen(!open);
        }}
      >
        <Ellipsis size={17} aria-hidden="true" />
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_FILES}
        multiple
        className="rd-hidden-input"
        aria-label="Open a file"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          if (picked.length) file.onImport(picked);
          e.target.value = "";
          setOpen(false);
        }}
      />
      {open && (
        <div className="rd-menu rd-menu--right rd-menu--wide" role="menu" aria-label="More">
          <p className="rd-pop-label">Open</p>
          <button type="button" role="menuitem" onClick={() => inputRef.current?.click()}>
            <span className="rd-menu-check"><FilePlus2 size={14} aria-hidden="true" /></span>
            Open file… <span className="rd-menu-hint rd-menu-hint--inline">PDF, Word, HTML, text</span>
          </button>
          <button type="button" role="menuitem" aria-expanded={linking} onClick={() => setLinking((v) => !v)}>
            <span className="rd-menu-check"><Globe size={14} aria-hidden="true" /></span>
            Open link…
          </button>
          {linking && (
            <LinkForm
              autoFocus
              showTabShortcut
              onOpen={(url) => {
                setOpen(false);
                file.onOpenLink(url);
              }}
            />
          )}

          <div className="rd-menu-sep" role="separator" />
          <button type="button" role="menuitem" disabled={!onBackup} onClick={onBackup && item(onBackup)}>
            <span className="rd-menu-check"><Download size={14} aria-hidden="true" /></span>
            Download library backup <span className="rd-menu-hint rd-menu-hint--inline">ZIP</span>
          </button>

          {file.name && (
            <>
              <div className="rd-menu-sep" role="separator" />
              {phone && (
                <div className="rd-phone-only">
                  <p className="rd-pop-label">Reading</p>
                  {!phone.textView && <>
                    <button type="button" role="menuitemradio" aria-checked={phone.view === "single"} onClick={item(() => phone.onView("single"))}>
                      <span className="rd-menu-check">{phone.view === "single" && <Check size={14} aria-hidden="true" />}</span>Single page
                    </button>
                    <button type="button" role="menuitemradio" aria-checked={phone.view === "two"} onClick={item(() => phone.onView("two"))}>
                      <span className="rd-menu-check">{phone.view === "two" && <Check size={14} aria-hidden="true" />}</span>Two pages
                    </button>
                  </>}
                  <button type="button" role="menuitem" onClick={item(phone.onZoomIn)}>
                    <span className="rd-menu-check"><ZoomIn size={14} aria-hidden="true" /></span>Zoom in
                  </button>
                  <button type="button" role="menuitem" onClick={item(phone.onZoomOut)}>
                    <span className="rd-menu-check"><ZoomOut size={14} aria-hidden="true" /></span>Zoom out
                  </button>
                  <button type="button" role="menuitem" onClick={item(phone.onFit)}>
                    <span className="rd-menu-check"><Columns2 size={14} aria-hidden="true" /></span>{phone.textView ? "Default text size" : "Fit width"}
                  </button>
                  <button type="button" role="menuitem" onClick={item(phone.onFind)}>
                    <span className="rd-menu-check"><Search size={14} aria-hidden="true" /></span>Find in document
                  </button>
                </div>
              )}
              <p className="rd-pop-label">This document</p>
              <button type="button" role="menuitem" onClick={item(file.onInfo)}>
                <span className="rd-menu-check"><Info size={14} aria-hidden="true" /></span>
                Document info
              </button>
              {onExport && (
                <div className="rd-narrow-only">
                  {EXPORTS.map((x) => (
                    <button key={x.format} type="button" role="menuitem" onClick={item(() => onExport(x.format))}>
                      <span className="rd-menu-check"><Download size={14} aria-hidden="true" /></span>
                      {x.label}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                role="menuitem"
                className={confirming ? "rd-danger" : undefined}
                onClick={() => {
                  if (!confirming) return setConfirming(true);
                  setOpen(false);
                  file.onRemove();
                }}
              >
                <span className="rd-menu-check"><Trash2 size={14} aria-hidden="true" /></span>
                {confirming ? `Click again to remove “${file.name}” and its notes` : "Remove this document…"}
              </button>
            </>
          )}

          <div className="rd-menu-sep" role="separator" />
          <p className="rd-pop-label">Appearance</p>
          {themes.map((t) => (
            <button key={t.value} type="button" role="menuitemradio" aria-checked={theme === t.value} onClick={() => onTheme(t.value)}>
              <span className="rd-menu-check">{theme === t.value ? <Check size={14} aria-hidden="true" /> : t.icon}</span>
              {t.label}
            </button>
          ))}
          <div className="rd-menu-sep" role="separator" />
          {onNotesFolder && isDesktop() && (
            <button type="button" role="menuitem" onClick={item(onNotesFolder)}>
              <span className="rd-menu-check"><FolderOpen size={14} aria-hidden="true" /></span>
              Notes folder…
            </button>
          )}
          <button type="button" role="menuitem" onClick={item(onTour)}>
            <span className="rd-menu-check"><Compass size={14} aria-hidden="true" /></span>
            Intro and tour
          </button>
        </div>
      )}
    </div>
  );
}
