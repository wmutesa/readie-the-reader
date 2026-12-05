---
title: Readie — device and browser checklist
subtitle: What to check by hand on real devices before calling the web app finished
---

# Device and browser checklist

CI runs Chromium at desktop and phone sizes. The Browser compatibility workflow runs WebKit on macOS and Firefox on Linux. Record the build revision, OS, browser version and result for the real-device checks below.

Open **https://readie.engineering-willy-mutesa.workers.dev/** (home page) and **/app/** (the web app).

| Device and browser | Home page | Open a PDF | Open a Word file | Open a web link | Mark up, notes, find | Download notes | Storage full message | Install (Dock / home screen) |
|---|---|---|---|---|---|---|---|---|
| iPhone, Safari | | | | | | | | |
| iPad, Safari | | | | | | | | |
| Android phone, Chrome | | | | | | | | |
| Mac, Safari | | | | | | | | |
| Mac, Chrome | | | | | | | | |
| Mac, Firefox | | | | | | | | |
| Windows, Chrome | | | | | | | | |
| Windows, Edge | | | | | | | | |

## What each check means

- **Home page:** loads, the install steps match the device, the buttons open `/app/`.
- **Open a PDF:** the sample paper (Try a sample paper) and one of your own PDFs. The opening card appears in the middle of the
  screen and goes away when the page shows.
- **Open a Word file, web link:** a `.docx` file, and a link to an article.
- **Mark up, notes, find:** highlight, underline, pen, one note, a search. Reload: the marks and notes are still there.
- **Download notes:** PDF and Word both open.
- **Backup and restore:** download a library backup and restore it in an empty browser profile. Compare the documents, notes and marks, then reload.
- **Slow connection:** throttle the connection, open a web link and verify a failed download leaves the current library intact. Retry when the connection recovers.
- **Storage retention:** reopen after a browser restart. In a disposable profile, clear site data and verify the backup restores the library.
- **Accessibility:** use the keyboard and a screen reader to open a file, reach the top-right More menu, back up the library and restore it.
- **Storage full message:** only if you can fill the browser's space (for example with a large file); the reader still
  opens and shows the warning, and nothing already saved is lost.
- **Install:** Safari on Mac: File → Add to Dock. iPhone: Share → Add to Home Screen. Chrome/Edge: install from the menu.
  The installed icon opens `/app/` full screen.

Report what fails, with the device, browser and version. Record the results in [issue #24](https://github.com/wmutesa/readie-the-reader/issues/24).
