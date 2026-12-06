import type { Match } from "./search";

interface Props {
  number: number;
  text: string;
  matches: Match[];
  current: Match | null;
}

export function PaperTranscript({ number, text, matches, current }: Props) {
  return (
    <section data-page={number} className="rd-transcript-page" aria-label={`Page ${number}`}>
      <h2>Page {number}</h2>
      {text.trim() ? (
        <div className="rd-transcript-text">
          {matches.map((match, index) => {
            const before = text.slice(matches[index - 1]?.end ?? 0, match.start);
            return (
              <span key={match.start}>
                {before}
                <mark data-current-match={match === current ? "" : undefined}>{text.slice(match.start, match.end)}</mark>
              </span>
            );
          })}
          {text.slice(matches.at(-1)?.end ?? 0)}
        </div>
      ) : <p>This page has no selectable text.</p>}
    </section>
  );
}
