import { webAddress } from "./webSource";

const SOURCE = "annotate";

export function tabSource(hash: string): string | undefined {
  const source = new URLSearchParams(hash.slice(1)).get(SOURCE);
  if (!source || source.length > 4096) return undefined;
  return webAddress(source);
}

export function readieBookmark(appUrl: string): string {
  // Only the current address is handed off. The Readie tab asks before fetching it.
  return `javascript:(()=>{if(/^https?:$/.test(location.protocol)){window.open(${JSON.stringify(appUrl + "#" + SOURCE + "=")}+encodeURIComponent(location.href),"_blank","noopener,noreferrer")}})()`;
}
