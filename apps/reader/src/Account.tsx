import { useEffect, useState } from "react";

interface Session {
  enabled: boolean;
  user: { name: string } | null;
}

export function Account() {
  const [session, setSession] = useState<Session>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/account", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Account request failed");
        setSession(await res.json() as Session);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);

  const name = session?.user?.name.trim() || "Guest";
  const initials = name.split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toUpperCase();

  return (
    <details className="rd-workspace-account" onKeyDown={(event) => {
      if (event.key !== "Escape" || !event.currentTarget.open) return;
      event.stopPropagation();
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }}>
      <summary aria-label={`${name} account`} title={name}>
        <span aria-hidden="true" className="rd-account-avatar">{initials}</span>
        <span className="rd-account-name">{name}</span>
        <span className="rd-account-chevron" aria-hidden="true" />
      </summary>
      <div className="rd-account-card">
        <strong>{name}</strong>
        <p>Your reading library is stored in this browser.</p>
        {session?.user ? (
          <form method="post" action="/api/account/sign-out"><button type="submit">Sign out</button></form>
        ) : session?.enabled ? (
          <a href="/api/account/sign-in">Continue with GitHub</a>
        ) : <p>{failed ? "Account service is unavailable." : session ? "Sign-in is unavailable on this deployment." : "Checking sign-in…"}</p>}
        {new URLSearchParams(window.location.search).has("account-error") && <p role="alert">Sign-in didn’t finish. Try again.</p>}
      </div>
    </details>
  );
}
