// Find in document. Works on the same page text that selections and highlights use, so a match
// has exact offsets and can be painted like a highlight.

export interface Match {
  page: number;
  start: number;
  end: number;
}

const MAX_MATCHES = 5000;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * All case-insensitive matches of `query` across the pages, in reading order.
 * Spaces in the query match any run of whitespace, so a phrase is found even when the PDF
 * breaks the line in the middle of it.
 */
export function findMatches(pageTexts: readonly string[], query: string): Match[] {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const pattern = new RegExp(words.map(escapeRegExp).join("\\s+"), "gi");
  const matches: Match[] = [];
  for (let i = 0; i < pageTexts.length; i++) {
    const text = pageTexts[i] ?? "";
    pattern.lastIndex = 0;
    for (let found = pattern.exec(text); found; found = pattern.exec(text)) {
      matches.push({ page: i + 1, start: found.index, end: found.index + found[0].length });
      if (matches.length >= MAX_MATCHES) return matches;
      if (found[0].length === 0) pattern.lastIndex++;
    }
  }
  return matches;
}

/** The next/previous match index, wrapping around. `count` is the number of matches. */
export function stepMatch(current: number, direction: 1 | -1, count: number): number {
  if (count === 0) return 0;
  return (current + direction + count) % count;
}
