import { ArrowLeft, Check } from "lucide-react";

/** A format for reading notes: what to capture about a source, in this order. */
export const NOTES_TEMPLATE = `Source and topic:

Main claim (one sentence, in my own words):

Evidence and method:
- 

Key terms:
- 

Questions I still have:
- 

Summary (2–3 sentences, written without looking):

Connections (lectures, other readings, my project):
- 
`;

const TIPS: { title: string; body: string }[] = [
  { title: "Use your own words", body: "Rewriting an idea is how you find out whether you understood it. Copy only short quotes — select text and press Note, so the page number comes with it." },
  { title: "Less, but better", body: "Capture the claim, the evidence and what it means — not every sentence. One idea per line; start a line with “- ” for a list." },
  { title: "Questions are notes too", body: "Write down what confuses you or what you doubt. Those lines are the ones worth coming back to." },
  { title: "Summarise as you go", body: "After each section, write one or two sentences without looking at the page. If you can’t, read it again." },
  { title: "Connect it", body: "Link the reading to a lecture, another paper or your own project. Connected ideas are the ones you remember." },
  { title: "Review soon", body: "Reread your notes within a day, and turn key points into questions to test yourself." },
];

export interface NotesGuideProps {
  /** Puts the format into the notes, ready to fill in. */
  onUseFormat(): void;
  onClose(): void;
  /** True when there is nothing written yet (first time). */
  empty: boolean;
}

/** How to take good notes: a short guide and a ready-made format, shown the first time and from the ? button. */
export function NotesGuide({ onUseFormat, onClose, empty }: NotesGuideProps) {
  return (
    <div className="rd-guide" role="region" aria-label="How to take good notes">
      <p className="rd-guide-kicker">Guide</p>
      <h3>How to take good notes</h3>
      <p className="rd-guide-lede">Good notes are short, in your own words, and full of your questions. Here is what helps most:</p>
      <ol className="rd-guide-tips">
        {TIPS.map((t) => (
          <li key={t.title}>
            <strong>{t.title}.</strong> {t.body}
          </li>
        ))}
      </ol>
      <h4>A simple format</h4>
      <pre className="rd-guide-format" aria-label="Note format">{NOTES_TEMPLATE.trim()}</pre>
      <div className="rd-guide-actions">
        <button type="button" className="rd-primary" onClick={onUseFormat}>
          <Check size={14} aria-hidden="true" /> Use this format
        </button>
        <button type="button" onClick={onClose}>
          <ArrowLeft size={14} aria-hidden="true" /> {empty ? "Start writing" : "Back to my notes"}
        </button>
      </div>
    </div>
  );
}
