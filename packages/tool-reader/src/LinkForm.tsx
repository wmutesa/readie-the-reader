import { useState } from "react";
import { isDesktop } from "@readie/desktop";
import { readieBookmark } from "./tabSource";

/** A small form for a web address: any page, PDF, Word file, image or text on the web. */
export function LinkForm({ onOpen, autoFocus, showTabShortcut }: { onOpen(url: string): void; autoFocus?: boolean; showTabShortcut?: boolean }) {
  const [url, setUrl] = useState("");
  const shortcut = showTabShortcut && !isDesktop() ? readieBookmark(new URL("/app/", window.location.href).href) : null;
  return (
    <>
    <form
      className="rd-link-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (url.trim()) onOpen(url.trim());
      }}
    >
      <input type="text" inputMode="url" aria-label="Web link" placeholder="Paste a link: https://…" value={url} autoFocus={autoFocus} onChange={(e) => setUrl(e.target.value)} />
      <button type="submit" className="rd-primary" disabled={url.trim() === ""}>Open</button>
    </form>
    {shortcut && (
      <details className="rd-tab-shortcut">
        <summary>Annotate from another tab</summary>
        <p>Create a bookmark called Readie and paste this as its address. Use it while viewing a page or online PDF.</p>
        <textarea rows={2} aria-label="Readie bookmark address" value={shortcut} readOnly onFocus={(e) => e.currentTarget.select()} />
        <p>If the bookmark is unavailable, copy the page address and paste it above. For PDFs behind a sign-in, download the file and open it in Readie.</p>
      </details>
    )}
    </>
  );
}
