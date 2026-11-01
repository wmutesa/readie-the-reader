import { useEffect, useLayoutEffect, useRef, useState } from "react";

const SAVE_DELAY = 400;

export interface NoteEditorProps {
  value: string;
  /** Called with the latest text a moment after typing stops, and when the box loses focus. */
  onSave(text: string): void;
  onBlur?(text: string): void;
  label: string;
  placeholder?: string;
  autoFocus?: boolean;
  /** Smallest height in lines. */
  rows?: number;
}

/**
 * A note's text box. There is no Save button: what you type is saved a moment after you stop, and
 * again when you leave the box. The box grows with its text.
 */
export function NoteEditor({ value, onSave, onBlur, label, placeholder, autoFocus, rows = 2 }: NoteEditorProps) {
  const [text, setText] = useState(value);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const saved = useRef(value);
  const ref = useRef<HTMLTextAreaElement>(null);
  const latest = useRef({ text, onSave });

  useLayoutEffect(() => {
    latest.current = { text, onSave };
    const el = ref.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  });

  useEffect(() => {
    if (text === saved.current) return;
    const timer = setTimeout(() => {
      saved.current = text;
      onSave(text);
      setStatus("saved");
    }, SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [text, onSave]);

  // A note created a moment after a button press is already on screen; take the focus then.
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  // Save anything still pending when the note goes away (e.g. the panel closes).
  useEffect(
    () => () => {
      const { text: last, onSave: save } = latest.current;
      if (last !== saved.current) save(last);
    },
    [],
  );

  return (
    <div className="rd-editor">
      <textarea
        ref={ref}
        aria-label={label}
        placeholder={placeholder}
        rows={rows}
        autoFocus={autoFocus}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setStatus("saving");
        }}
        onBlur={() => {
          if (text !== saved.current) {
            saved.current = text;
            onSave(text);
            setStatus("saved");
          }
          onBlur?.(text);
        }}
      />
      <span className="rd-editor-status" aria-live="polite">{status === "saving" ? "Saving…" : status === "saved" ? "Saved" : ""}</span>
    </div>
  );
}
