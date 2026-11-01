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

## Signing (before a public launch)
Unsigned apps show a warning: on macOS right-click → Open the first time; on Windows "More info → Run
anyway". To remove it, add an Apple Developer ID certificate and notarisation (macOS) and a code-signing
certificate (Windows) as repository secrets; see the Tauri distribution guides.
