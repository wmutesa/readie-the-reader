import { useEffect, useRef } from "react";

export function TabSourceDialog({ source, busy, onOpen, onDismiss }: {
  source: string;
  busy: boolean;
  onOpen(): void;
  onDismiss(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);
  return (
    <dialog ref={dialog} className="rd-tab-source" aria-labelledby="rd-tab-source-title" onCancel={onDismiss}>
      <h2 id="rd-tab-source-title">Annotate this link in Readie?</h2>
      <p className="rd-tab-source-address">{source}</p>
      <p>Readie opens the saved copy if you already have one. To import a new copy, it sends this address to its link fetcher.</p>
      <div className="rd-tab-source-actions">
        <button type="button" onClick={onDismiss}>Cancel</button>
        <button type="button" className="rd-primary" disabled={busy} onClick={onOpen}>Open for annotation</button>
      </div>
    </dialog>
  );
}
