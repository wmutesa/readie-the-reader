import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleAlert, FilePlus2, Globe, X } from "lucide-react";
import { ACCEPTED_FILES } from "./fileTypes";
import { LinkForm } from "./LinkForm";

/** What PRIME Reader opens, each with a light accent color (small, not shouty). */
const FORMATS: { label: string; tint: string }[] = [
  { label: "PDF", tint: "#FCE9A6" },
  { label: "Word (.docx)", tint: "#CFE3F7" },
  { label: "Web page link", tint: "#D2EDDF" },
  { label: "HTML", tint: "#E3D7F7" },
  { label: "Markdown", tint: "#F7D4DE" },
  { label: "Plain text", tint: "#DEDEDA" },
];

/** Practical next steps, picked from what went wrong. */
function nextSteps(message: string): string[] {
  const m = message.toLowerCase();
  const steps: string[] = [];
  if (/javascript|login|readable text|empty/.test(m)) steps.push("Open the page in your browser, choose File → Print → Save as PDF, then open that PDF here.");
  if (/not a kind of file|could not be read as a pdf/.test(m)) steps.push("Save it as PDF or Word (.docx) first — in most apps: File → Export (or Print → Save as PDF).");
  if (/picture/.test(m)) steps.push("Put the picture in a Word file or PDF, then open that.");
  if (/too large|50 mb/.test(m)) steps.push("Files up to 50 MB open from a link — download it and open the file instead, or split it.");
  if (/too long to answer|could not be reached|offline|error \(|answered with an error/.test(m)) steps.push("Check the address, then try again in a moment. Some sites refuse automated readers.");
  if (/protected|damaged/.test(m)) steps.push("Download the original or your notes instead, or remove the PDF's protection in the app that made it.");
  if (steps.length === 0) steps.push("Try another file or link, or save the document as PDF and open that.");
  return steps;
}

export interface IssueCardProps {
  kind: "open" | "download";
  message: string;
  onClose(): void;
  onImport?(file: File): void;
  onOpenLink?(url: string): void;
}

/** A calm card that explains why something could not be opened or downloaded, and what to do next. */
export function IssueCard({ kind, message, onClose, onImport, onOpenLink }: IssueCardProps) {
  const [linking, setLinking] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    cardRef.current?.focus();
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [onClose]);

  return createPortal(
    <div className="rd-issue" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={cardRef} className="rd-issue-card" role="alertdialog" aria-modal="true" aria-labelledby="rd-issue-title" aria-describedby="rd-issue-message" tabIndex={-1}>
        <button type="button" className="rd-issue-close" aria-label="Close" onClick={onClose}>
          <X size={16} aria-hidden="true" />
        </button>
        <span className="rd-issue-icon" aria-hidden="true">
          <CircleAlert size={22} />
        </span>
        <h2 id="rd-issue-title">{kind === "open" ? "This couldn’t be opened" : "The download didn’t work"}</h2>
        <p id="rd-issue-message" className="rd-issue-message">{message}</p>

        {kind === "open" && (
          <>
            <p className="rd-issue-label">PRIME Reader opens</p>
            <ul className="rd-issue-formats">
              {FORMATS.map((f) => (
                <li key={f.label}>
                  <span className="rd-issue-dot" style={{ background: f.tint }} aria-hidden="true" />
                  {f.label}
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="rd-issue-label">What you can do</p>
        <ul className="rd-issue-steps">
          {nextSteps(message).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>

        {linking && onOpenLink && (
          <div className="rd-issue-link">
            <LinkForm
              autoFocus
              onOpen={(url) => {
                onClose();
                onOpenLink(url);
              }}
            />
          </div>
        )}

        <div className="rd-issue-actions">
          {kind === "open" && onImport && (
            <button type="button" className="rd-primary" onClick={() => fileRef.current?.click()}>
              <FilePlus2 size={15} aria-hidden="true" /> Open a file
            </button>
          )}
          {kind === "open" && onOpenLink && (
            <button type="button" className="rd-issue-secondary" aria-expanded={linking} onClick={() => setLinking((v) => !v)}>
              <Globe size={15} aria-hidden="true" /> Try a link
            </button>
          )}
          <button type="button" className="rd-issue-quiet" onClick={onClose}>
            {kind === "open" ? "Not now" : "Close"}
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPTED_FILES}
          className="rd-hidden-input"
          aria-label="Choose a file to open"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file && onImport) {
              onClose();
              onImport(file);
            }
          }}
        />
      </div>
    </div>,
    document.body,
  );
}
