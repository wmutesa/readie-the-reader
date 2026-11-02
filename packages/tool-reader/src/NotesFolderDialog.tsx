import { useState } from "react";
import { X } from "lucide-react";
import { chooseFolder } from "@readie/desktop";
import type { NotesFolderSettings, NotesFormat } from "./notesFolder";

export interface NotesFolderDialogProps {
  settings: NotesFolderSettings | null;
  status: string | null;
  onSave(next: NotesFolderSettings | null): void;
  onClose(): void;
}

/** Choose a folder for the notes and which formats to write there. Click outside or Escape closes it. */
export function NotesFolderDialog({ settings, status, onSave, onClose }: NotesFolderDialogProps) {
  const [path, setPath] = useState(settings?.path ?? "");
  const [formats, setFormats] = useState<NotesFormat[]>(settings?.formats ?? ["docx"]);
  const toggle = (format: NotesFormat) => setFormats((current) => (current.includes(format) ? current.filter((f) => f !== format) : [...current, format]));
  const pick = async () => {
    const chosen = await chooseFolder("Choose a folder for your notes");
    if (chosen) setPath(chosen);
  };

  return (
    <div className="rd-folder-backdrop" onMouseDown={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="notes-folder-title"
        className="rd-folder"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <header className="rd-folder-head">
          <h2 id="notes-folder-title">Save notes to a folder</h2>
          <button type="button" className="rd-icon" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <p className="rd-folder-lede">All documents’ notes go into one file per format, updated as you type.</p>
        <button type="button" className="rd-folder-pick" onClick={() => void pick()}>
          {path || "Choose folder…"}
        </button>
        <fieldset className="rd-folder-formats">
          <legend>Formats</legend>
          <label>
            <input type="checkbox" checked={formats.includes("pdf")} onChange={() => toggle("pdf")} /> PDF
          </label>
          <label>
            <input type="checkbox" checked={formats.includes("docx")} onChange={() => toggle("docx")} /> Word (.docx), also opens in Google Docs
          </label>
        </fieldset>
        {status && <p className="rd-folder-status" role="status">{status}</p>}
        <footer className="rd-folder-actions">
          {settings && (
            <button type="button" className="rd-folder-stop" onClick={() => onSave(null)}>
              Stop saving
            </button>
          )}
          <button type="button" className="rd-primary" disabled={!path || formats.length === 0} onClick={() => onSave({ path, formats })}>
            Save to this folder
          </button>
        </footer>
      </section>
    </div>
  );
}
