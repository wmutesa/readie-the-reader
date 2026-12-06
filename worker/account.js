const STATE = "__Host-readie-oauth";
const SESSION = "__Host-readie-session";
const SESSION_SECONDS = 86400;
const encoder = new TextEncoder();

const base64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unbase64 = (value) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
const random = () => base64(crypto.getRandomValues(new Uint8Array(32)));
const cookie = (name, value, age) => `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;

function getCookie(request, name) {
  const prefix = `${name}=`;
  return request.headers.get("cookie")?.split(/;\s*/).find((part) => part.startsWith(prefix))?.slice(prefix.length);
}

function redirect(location, cookies = []) {
  const headers = new Headers({ location, "cache-control": "no-store", "referrer-policy": "no-referrer" });
  for (const value of cookies) headers.append("set-cookie", value);
  return new Response(null, { status: 303, headers });
}

function sessionKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function readSession(request, secret) {
  const [payload, signature] = (getCookie(request, SESSION) ?? "").split(".");
  if (!payload || !signature || payload.length > 2000 || signature.length !== 43) return null;
  try {
    const valid = await crypto.subtle.verify("HMAC", await sessionKey(secret), unbase64(signature), encoder.encode(payload));
    if (!valid) return null;
    const session = JSON.parse(new TextDecoder().decode(unbase64(payload)));
    return session.expires > Date.now() && typeof session.user?.name === "string" ? session.user : null;
  } catch {
    return null;
  }
}

export async function handleAccount(request, env) {
  const url = new URL(request.url);
  const enabled = Boolean(env.GITHUB_OAUTH_CLIENT_ID && env.GITHUB_OAUTH_CLIENT_SECRET && env.READIE_SESSION_SECRET?.length >= 32);
  if (url.pathname === "/api/account" && request.method === "GET") {
    return Response.json({ enabled, user: enabled ? await readSession(request, env.READIE_SESSION_SECRET) : null }, { headers: { "cache-control": "no-store" } });
  }
  if (url.pathname === "/api/account/sign-out" && request.method === "POST") {
    if (request.headers.get("origin") !== url.origin) return new Response("Forbidden", { status: 403 });
    return redirect("/app/", [cookie(SESSION, "", 0)]);
  }
  if (request.method !== "GET") return new Response(null, { status: 405 });
  if (!enabled) return redirect("/app/?account-error=unavailable");

  const callback = new URL("/api/account/callback", url.origin).href;
  if (url.pathname === "/api/account/sign-in") {
    const state = random();
    const verifier = random();
    const challenge = base64(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier))));
    const target = new URL("https://github.com/login/oauth/authorize");
    target.search = new URLSearchParams({
      client_id: env.GITHUB_OAUTH_CLIENT_ID, redirect_uri: callback, state,
      code_challenge: challenge, code_challenge_method: "S256",
    }).toString();
    return redirect(target.href, [cookie(STATE, `${state}.${verifier}`, 600)]);
  }
  if (url.pathname !== "/api/account/callback") return new Response(null, { status: 404 });
  const expiredState = cookie(STATE, "", 0);
  const fail = () => redirect("/app/?account-error=sign-in", [expiredState]);
  const [state, verifier] = (getCookie(request, STATE) ?? "").split(".");
  const code = url.searchParams.get("code");
  if (!code || !state || !verifier || state !== url.searchParams.get("state")) return fail();

  try {
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST", headers: { accept: "application/json" },
      body: new URLSearchParams({
        code, client_id: env.GITHUB_OAUTH_CLIENT_ID, client_secret: env.GITHUB_OAUTH_CLIENT_SECRET,
        redirect_uri: callback, code_verifier: verifier,
      }),
    });
    if (!tokenResponse.ok) return fail();
    const { access_token: token } = await tokenResponse.json();
    if (typeof token !== "string") return fail();
    const profileResponse = await fetch("https://api.github.com/user", {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "Readie" },
    });
    if (!profileResponse.ok) return fail();
    const profile = await profileResponse.json();
    if (!Number.isSafeInteger(profile.id) || typeof profile.login !== "string") return fail();
    const name = (typeof profile.name === "string" && profile.name.trim() ? profile.name : profile.login).slice(0, 100);
    const payload = base64(encoder.encode(JSON.stringify({ user: { id: profile.id, name }, expires: Date.now() + SESSION_SECONDS * 1000 })));
    const signature = base64(new Uint8Array(await crypto.subtle.sign("HMAC", await sessionKey(env.READIE_SESSION_SECRET), encoder.encode(payload))));
    return redirect("/app/", [expiredState, cookie(SESSION, `${payload}.${signature}`, SESSION_SECONDS)]);
  } catch {
    return fail();
  }
}
