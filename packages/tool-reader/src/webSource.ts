/** Only public web schemes go into source controls or exported PDF links. */
export function webAddress(value: string | undefined, base?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value, base);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
  } catch {
    // Missing or invalid source.
  }
}
