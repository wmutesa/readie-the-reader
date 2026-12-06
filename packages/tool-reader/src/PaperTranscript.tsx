import type { Match } from "./search";

interface Props {
  number: number;
  text: string;
  matches: Match[];
  current: Match | null;
}

export function PaperTranscript({ number, text, matches, current }: Props) {
  // A PDF text extractor emits a newline for each printed line. Reflow single
  // line breaks while keeping blank lines and the offsets used by search.
  const flowing = text.replace(/(?<!\n)\n(?!\n)/g, " ");
  return (
    <section data-page={number} className="rd-transcript-page" aria-label={`Page ${number}`}>
      <h2>Page {number}</h2>
      {text.trim() ? (
        <div className="rd-transcript-text">
          {matches.map((match, index) => {
            const before = flowing.slice(matches[index - 1]?.end ?? 0, match.start);
            return (
              <span key={match.start}>
                {before}
                <mark data-current-match={match === current ? "" : undefined}>{flowing.slice(match.start, match.end)}</mark>
              </span>
            );
          })}
          {flowing.slice(matches.at(-1)?.end ?? 0)}
        </div>
      ) : <p>This page has no selectable text.</p>}
    </section>
  );
}
