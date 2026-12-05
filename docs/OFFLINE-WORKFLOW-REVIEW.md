# Offline reading and annotation review

| Workflow | What works in this change | What still needs work |
|---|---|---|
| Saving and recovery | Documents offers a ZIP containing Preview-readable copies, notes in PDF and text, and an exact Readie restore file. Desktop ZIP export uses the native folder picker. | The live library still lives in its browser or desktop webview profile. A Finder folder is an export destination. |
| Imported sources | Converted pages preserve safe clickable links in PDF, expose page links in web Document info, and give audio, video and frames explicit source links. Canva and Slides get a source page for notes. | Interactive presentations play at their original source with its own permissions. A PDF cannot carry an interactive copy of these sites. |
| Annotating a live tab | The prototype extension captures a selection and a note on the explicitly activated page, saves locally, and exports editable Markdown. | Visual highlights last for the page session. Automatic Readie library handoff and restoring in-page highlights after reload remain open. |
| Multiple versions | Copies stay independent, and repeated names are labeled in the document list. The ZIP also uses distinct filenames. | Version comparison and grouping by source are future work. |
| Reading controls | Extra notes colors stay behind a disclosure to keep the common tools visible. Dictionary lookups recognize possessives and retry after temporary failures. | Dictionary coverage is still limited to the bundled English lexicon. |

Browser download histories label a download with its origin. A preview frame or
hosting domain can therefore appear as the source even when the exported file
has a Readie filename. Native ZIP export uses the operating system's folder
picker instead. Archives contain private files in readable form.

The browser extension uses only active-tab access, scripting and local storage.
There is no account or cloud synchronization. Check the extension on the
target browser and the folder picker on a signed macOS or Windows build before
distributing them.
