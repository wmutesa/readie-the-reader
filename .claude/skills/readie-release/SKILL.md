---
name: readie-release
description: Ship and verify a Readie release end to end (desktop apps for macOS and Windows, and the website's version): decide the version, bump every place it is recorded, run the checks, update the docs, build and publish on GitHub, check the three release files and their sizes, tell the owner how to reinstall, and check visual desktop fixes without the installed app. Use when the owner says publish, release, ship, update the apps, check the build or check the release.
---

# Readie release

Use this with `readie-workflow` (the project brief and the approval loop). A release is public, so the
owner approves the version and the publish step before anything goes out. Work on `main`.

## 1. Decide and confirm

- Version: patch (0.10.1 → 0.10.2) for fixes; minor (0.10.x → 0.11.0) for new features. Say which one you chose.
- Ask for approval to publish, naming the version and the changes in one line each. Wait for a yes.
- Check the build status before changing anything: a publish that is already running must finish first.

## 2. Bump the version everywhere it is recorded

| Place | What to change |
|---|---|
| `apps/desktop/src-tauri/tauri.conf.json` | `"version"` |
| `apps/desktop/src-tauri/Cargo.toml` | `version` |
| `package.json` (root) | `"version"` |
| `site/index.html` | the number in `data-desktop-version` (the website's download section) |

`npm run release:check` fails if the site's number differs from the desktop app (`check:versions`).
Download buttons on the site always fetch GitHub's latest release, so they need no change.

## 3. Docs for the release

- `CHANGELOG.md`: rename the top "Unreleased" heading to `## X.Y.Z — YYYY-MM-DD` (keep one "Unreleased"
  heading above it for the next work).
- `docs/wiki/Release-notes.md`: add a `## X.Y.Z — date` section with the owner-facing highlights.
- `docs/DEVELOPMENT.md`: a dated line for the release.
- `docs/LIMITS.md`: download sizes, after step 6 (measured from the release files, not guessed).
- `npm run docs:pdf` to regenerate `docs/pdf/*.pdf`.

## 4. Checks (all must pass before the commit)

```bash
npm run check            # lint, typecheck, unit tests, host check
npm run release:check    # production files, sizes, site version
PW_CHROMIUM=$(ls -d /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell | head -1) npm run e2e
```

If a check fails, fix it. Never weaken a test to get green.

## 5. Commit, push, then build

1. Commit with the attribution lines, `git pull --rebase origin main`, `git push -u origin main`.
2. If Rust or the window code changed, run the desktop build without publishing first (inputs `{}`).
   It is the only compile check for macOS and Windows.
3. Publish: run the desktop workflow on `main` with inputs `{"publish": "true", "version": "X.Y.Z"}`.
   The build runs first; if either platform fails, nothing is published.
4. The GitHub connector may allow only one repository name. Use the one the error lists as allowed
   (the repo was renamed from `prime-reader` to `readie-reader`; both names reach the same repository).
   Poll the run with `actions_list` (`list_workflow_runs`, resource `desktop.yml`) about every ten minutes; the
   run takes about ten minutes.

## 6. Verify the release (do not report "published" until this is done)

- `get_release_by_tag` with `desktop-vX.Y.Z`: it must be `draft: false`, `prerelease: false`, and have exactly
  these assets: `Readie-macOS.dmg`, `Readie-Windows-setup.exe`, `Readie-Windows.msi`.
- Record the sizes from the `size` field (bytes; MB = bytes / 1,000,000). Put them in `docs/LIMITS.md`,
  add the dated line, regenerate the PDFs, and push.
- `get_latest_release` must return the new tag (the website's buttons depend on it).
- Report to the owner: the tag, the three files and sizes, what is still untested (see §8).

## 7. Tell the owner how to reinstall

Give the steps for the platform they use, and the way to confirm the version first:

- Mac: Get Info (⌘I) on Readie shows the Version and the Where line. Quit Readie, move the old copy to the
  Trash, open the new `.dmg`, drag Readie into Applications (Replace), open it (Open Anyway if blocked).
- Windows: quit Readie (check the tray), run `Readie-Windows-setup.exe` (installs over the old version); if
  it refuses, uninstall in Settings → Apps first.
- Reinstalling keeps documents and notes (they are stored separately). Only the app's data folders hold
  them; do not tell the owner to delete those unless they want a clean start.
- The first symptom check: ask for the Version line before debugging code. Old screenshots usually mean an old build.

## 8. Checking desktop fixes without the installed app

Playwright cannot run the desktop app. Use the dev server with desktop markers:

1. Start `npm run dev -w apps/reader` in the background; wait until it prints the local address.
2. In a script (keep it in the scratchpad, not the repo), create a context with a Mac or Windows user agent and
   `addInitScript(() => { window.__TAURI_INTERNALS__ = {}; localStorage.setItem('readie:tour-done','true'); })`.
3. Open the sample paper, do the step you are checking, and take a screenshot. Look at the image before saying it works.
4. Stop the server by process id: `ps -eo pid,args | grep "[v]ite" | awk '{print $1}' | xargs -r kill`.
   Do not put a pattern that appears in the same command into `pkill -f` (it kills your own shell, exit 144).

Say clearly what is still untested: anything that needs a real Mac or PC (window dragging, the traffic-light
alignment, the Windows buttons, notes written into a folder). Give the owner a short manual test list.

## 9. Lessons (avoid repeating them)

- **Colour scope:** the reader's variables (`--pr-*`) are set on `.rd-root`, `.rd-tour`, `.rd-issue`. Any UI rendered
  outside them (for example, the notes-folder dialog after it moved to the reader view) loses its colours and font.
  Add its class to the same rule lists in `reader.css`, and check it visually.
- **Overlays stack:** when one dialog opens over another, hide or pause the lower one (`paused` on the tour), do not let both show.
- **Tauri 2 traffic lights:** `traffic_light_position` is macOS-only, needs `titleBarStyle: Overlay` and
  `decorations` on, and takes logical points. Check the exact position on a real Mac; the window
  is set in `apps/desktop/src-tauri/src/main.rs`.
- **Window APIs:** Windows-only window buttons need `core:window:allow-*` permissions in
  `apps/desktop/src-tauri/capabilities/default.json`.
- **Intro video:** it is recorded from the running app with a Playwright script and encoded with ffmpeg
  (H.264, 1280×800, 30 fps, AAC music, about 1.4 MB). The recording script lives in the scratchpad, not the repo; if
  you re-record, offer to move the script into `scripts/` first.
- **Tooling:** `gh` may be refused for the repo name the session allows; use the GitHub connector with the allowed name.
  The sandbox cannot reach `*.workers.dev` or the Mac/Windows apps: say so instead of guessing.

## 10. Release checklist (copy into the report)

- [ ] Version chosen and approved; every place bumped (§2)
- [ ] Docs: changelog, release notes, development log, PDFs (§3)
- [ ] `check`, `release:check`, `e2e` pass (§4)
- [ ] Pushed to `main`; CI green on the commit
- [ ] Desktop build (no publish) green, if the native code changed
- [ ] Publish run green; release has three files with stable names (§6)
- [ ] Sizes recorded in `docs/LIMITS.md`; PDFs regenerated; pushed
- [ ] Website shows the new version; latest-release check passes
- [ ] Owner told how to reinstall and to check the Version line
- [ ] Untested items listed for the owner (§8)
