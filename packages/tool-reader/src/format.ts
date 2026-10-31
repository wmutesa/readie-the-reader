/** "just now", "5 min ago", "2 h ago", or a date: used on comment cards. */
export function relativeTime(then: number, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(then).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Number of words in a piece of text (for the summary word count). */
export function wordCount(text: string): number {
  return text.trim() === "" ? 0 : text.trim().split(/\s+/).length;
}

/** Label for where a note sits: "p.4 · l.9", or "p.4" for a note on the whole page. */
export function locationLabel(page: number, line: number): string {
  return line > 0 ? `p.${page} · l.${line}` : `p.${page}`;
}
