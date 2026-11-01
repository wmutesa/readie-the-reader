import { useRef, useState } from "react";
import { Check, Compass, Download, Ellipsis, FilePlus2, Globe, Info, Monitor, Moon, NotebookPen, Sun, Trash2 } from "lucide-react";
import { ACCEPTED_FILES } from "./convert";
import { LinkForm } from "./LinkForm";
import { usePopover } from "./popover";

export type Theme = "light" | "dark" | "system";

export type ExportFormat = "annotated" | "original" | "notes-pdf" | "notes-word" | "notes-gdocs";

/** The main export formats, everywhere in the app: PDF, Word and Google Docs. */
export const EXPORTS: { format: ExportFormat; label: string; hint: string }[] = [
  { format: "notes-pdf", label: "Notes as PDF", hint: "Your notes, summaries and marked passages" },
  { format: "notes-word", label: "Notes as Word (.docx)", hint: "Opens in Word, Pages and LibreOffice" },
  { format: "notes-gdocs", label: "Notes for Google Docs", hint: "A .docx file: upload it to Google Drive and open it with Google Docs" },
  { format: "annotated", label: "Document as PDF, with my marks", hint: "Highlights, lines, pen and marker drawn in; notes at the end" },
  { format: "original", label: "Document as PDF, as imported", hint: "Without any marks" },
];

export interface FileActions {
  /** The open document's name, or null when nothing is open. */
  name: string | null;
  onImport(file: File): void;
  onOpenLink(url: string): void;
  onInfo(): void;
  onRemove(): void;
}

export interface MoreMenuProps {
  file: FileActions;
  theme: Theme;
  onTheme(theme: Theme): void;
  onTour(): void;
  /** How page numbers show on the page previews (two looks to choose from). */
  thumbNumbers: "corner" | "circle" | "gradient";
  onThumbNumbers(style: "corner" | "circle" | "gradient"): void;
  /** Shown in this menu only when the toolbar is too narrow to show them itself. */
  onSummary?(): void;
  onExport?(format: ExportFormat): void;
}

/** The ⋯ menu: open a file or link, document info, remove, appearance — and, on small screens, the tools that no longer fit. */
export function MoreMenu({ file, theme, onTheme, onTour, thumbNumbers, onThumbNumbers, onSummary, onExport }: MoreMenuProps) {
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
        className="rd-hidden-input"
        aria-label="Open a file"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) file.onImport(picked);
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
              onOpen={(url) => {
                setOpen(false);
                file.onOpenLink(url);
              }}
            />
          )}

          {file.name && (
            <>
              <div className="rd-menu-sep" role="separator" />
              <p className="rd-pop-label">This document</p>
              <button type="button" role="menuitem" onClick={item(file.onInfo)}>
                <span className="rd-menu-check"><Info size={14} aria-hidden="true" /></span>
                Document info
              </button>
              {onSummary && (
                <button type="button" role="menuitem" className="rd-narrow-only" onClick={item(onSummary)}>
                  <span className="rd-menu-check"><NotebookPen size={14} aria-hidden="true" /></span>
                  Summary
                </button>
              )}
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
          <p className="rd-pop-label">Page numbers on previews</p>
          {(["corner", "circle", "gradient"] as const).map((style) => (
            <button key={style} type="button" role="menuitemradio" aria-checked={thumbNumbers === style} onClick={() => onThumbNumbers(style)}>
              <span className="rd-menu-check">{thumbNumbers === style && <Check size={14} aria-hidden="true" />}</span>
              {style === "corner" ? "Number in the corner" : style === "circle" ? "Round badge" : "Shaded edge"}
            </button>
          ))}
          <div className="rd-menu-sep" role="separator" />
          <button type="button" role="menuitem" onClick={item(onTour)}>
            <span className="rd-menu-check"><Compass size={14} aria-hidden="true" /></span>
            Intro and tour
          </button>
        </div>
      )}
    </div>
  );
}
