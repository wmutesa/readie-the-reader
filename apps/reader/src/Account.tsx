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

  return (
    <details className="rd-workspace-account">
      <summary>{session?.user?.name || "Account"}</summary>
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
