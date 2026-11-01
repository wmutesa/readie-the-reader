# Readie desktop (macOS and Windows)

A [Tauri 2](https://tauri.app) shell around the reader web app: the built reader (`apps/reader/dist`)
is bundled into a small native app that opens one window. Documents, notes and marks are stored on the
computer, like the web app; web links go through the reader's own link fetcher.

This folder is **not** an npm workspace, so the web build and Cloudflare deploys never need Rust.

## Build (release workflow)
`.github/workflows/desktop.yml` builds on GitHub's macOS and Windows machines:
- **macOS:** a universal `.dmg` (Apple silicon and Intel), published as `Readie-macOS.dmg`.
- **Windows:** an installer `.exe` (per user, no admin rights) and an `.msi`, published as
  `Readie-Windows-setup.exe` and `Readie-Windows.msi`.

Push a tag `desktop-vX.Y.Z` to publish a release; run the workflow by hand to just build.

## Build locally
Needs Rust (`rustup`) and, on macOS, Xcode command-line tools.
```bash
VITE_LINK_FETCHER=https://prime-reader.engineering-willy-mutesa.workers.dev npm run build -w apps/reader
cd apps/desktop && npx @tauri-apps/cli@^2 build
```

## Signing and notarization (removes the warnings)
**macOS** — needs the Apple Developer Program ($99/year). Once you have it:
1. In Xcode or developer.apple.com, create a **Developer ID Application** certificate and export it
   from Keychain Access as a `.p12` file with a password.
2. Create an **app-specific password** for your Apple ID at appleid.apple.com.
3. Add these repository secrets (Settings → Secrets and variables → Actions):
   - `APPLE_CERTIFICATE`: the `.p12` file, base64-encoded (`base64 -i cert.p12 | pbcopy`)
   - `APPLE_CERTIFICATE_PASSWORD`: its password
   - `APPLE_SIGNING_IDENTITY`: e.g. `Developer ID Application: Your Name (TEAMID)`
   - `APPLE_ID`, `APPLE_PASSWORD` (the app-specific password), `APPLE_TEAM_ID`
4. Run the Desktop apps workflow again: Tauri signs and notarizes the app, and macOS opens it without
   any warning.

**Windows** — a code-signing certificate (an EV certificate removes SmartScreen warnings fastest);
wire it in the same way when you have one.

## Until it is signed
macOS: open once, then System Settings → Privacy & Security → **Open Anyway**. Windows: SmartScreen →
**More info → Run anyway**.
