import { useState } from "react";
import { Globe } from "lucide-react";

/** A small form for a web address: any page, PDF, Word file, image or text on the web. */
export function LinkForm({ onOpen, autoFocus }: { onOpen(url: string): void; autoFocus?: boolean }) {
  const [url, setUrl] = useState("");
  return (
    <form
      className="rd-link-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (url.trim()) onOpen(url.trim());
      }}
    >
      <Globe size={14} aria-hidden="true" />
      <input type="text" inputMode="url" aria-label="Web link" placeholder="Paste a link: https://…" value={url} autoFocus={autoFocus} onChange={(e) => setUrl(e.target.value)} />
      <button type="submit" className="rd-primary" disabled={url.trim() === ""}>Open</button>
    </form>
  );
}
