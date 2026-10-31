import { useState } from "react";
import type { FileInfo } from "./useDocument";

export interface LibraryControlsProps {
  files: FileInfo[];
  activeId: string | null;
  onOpen(id: string): void;
  onImport(file: File): void;
  onRemove(id: string): void;
}

/** Import a PDF, switch between saved PDFs, or remove one (asks twice, so it is never an accident). */
export function LibraryControls({ files, activeId, onOpen, onImport, onRemove }: LibraryControlsProps) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="rd-library">
      <label className="rd-import">
        <span>Import PDF</span>
        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImport(file);
            e.target.value = "";
          }}
        />
      </label>
      {files.length > 0 && (
        <>
          <select
            aria-label="Open a saved PDF"
            className="rd-filename"
            value={activeId ?? ""}
            onChange={(e) => {
              setConfirming(false);
              onOpen(e.target.value);
            }}
          >
            {files.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
          {activeId && (
            <button
              type="button"
              className={confirming ? "rd-danger" : undefined}
              onClick={() => {
                if (confirming) {
                  setConfirming(false);
                  onRemove(activeId);
                } else setConfirming(true);
              }}
              onBlur={() => setConfirming(false)}
            >
              {confirming ? "Really remove it and its notes?" : "Remove PDF"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
