# Offline reading and annotation review

| Workflow | What works in this change | What still needs work |
|---|---|---|
| Saving and recovery | The top-right More menu offers a ZIP containing Preview-readable copies, notes in PDF and text, and an exact Readie restore file. | The live library still lives in its browser or desktop webview profile. A Finder folder is an export destination. |
| Imported sources | Converted pages preserve safe clickable links in PDF, expose page links in web Document info, and give audio, video and frames explicit source links. Canva and Slides get a source page for notes. | Interactive presentations play at their original source with its own permissions. A PDF cannot carry an interactive copy of these sites. |
| Reading from another tab | The web bookmark opens the current address in Readie after confirmation and resumes an existing library copy when available. | Markup is saved with the Readie copy. Copy and paste the address if a browser PDF viewer blocks the bookmark. Download and open the PDF manually when the fetcher cannot access it. |
| Multiple versions | Copies stay independent, and repeated names are labeled in the document list. The ZIP also uses distinct filenames. | Version comparison and grouping by source are future work. |
| Reading controls | Extra notes colors stay behind a disclosure to keep the common tools visible. Dictionary lookups recognize possessives and retry after temporary failures. | Dictionary coverage is still limited to the bundled English lexicon. |

Browser download histories display the site's origin. The ZIP uses a Readie
filename and contains private files in readable form.

The web library saves to the current browser profile. Open Documents on the
same device and profile to continue reading. A ZIP backup can move the library
to a different profile.
