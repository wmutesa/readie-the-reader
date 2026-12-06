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

  const name = session?.user?.name || "Readie";
  const initials = session?.user ? name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() : "R";

  return (
    <details className="rd-workspace-account">
      <summary aria-label={session?.user?.name || "Account"}><span aria-hidden="true" className="rd-account-avatar">{initials}</span><span className="rd-account-name">{name}</span></summary>
      <p>Your reading library is stored in this browser.</p>
      {session?.user ? (
        <form method="post" action="/api/account/sign-out"><button type="submit">Sign out</button></form>
      ) : session?.enabled ? (
        <a href="/api/account/sign-in">Continue with GitHub</a>
      ) : <p>{failed ? "Account service is unavailable." : session ? "Sign-in is unavailable on this deployment." : "Checking sign-in…"}</p>}
      {new URLSearchParams(window.location.search).has("account-error") && <p role="alert">Sign-in didn’t finish. Try again.</p>}
    </details>
  );
}
