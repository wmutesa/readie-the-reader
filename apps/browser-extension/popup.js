/* global chrome, window, document, location, CSS, Highlight */
const note = document.querySelector("#note");
const selectionPreview = document.querySelector("#selection");
const save = document.querySelector("#save");
const download = document.querySelector("#download");
const status = document.querySelector("#status");
let page;
let storageKey;
let entries = [];
let saving = false;

function selectedText() {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return "";
  const parent = selection.anchorNode?.parentElement;
  if (parent?.closest("input, textarea, [contenteditable]")) return "";
  return selection.toString().trim().slice(0, 10000);
}

async function openPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || tab.id === undefined) throw new Error("Select a web page to take notes.");
  const url = new URL(tab.url);
  if (!["https:", "http:"].includes(url.protocol)) throw new Error("Readie notes are available on HTTP and HTTPS pages.");
  url.username = "";
  url.password = "";
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: selectedText });
  page = { url: url.href, title: (tab.title || url.hostname).slice(0, 300), tabId: tab.id, quote: result || "" };
  storageKey = "page:" + page.url;
  entries = (await chrome.storage.local.get(storageKey))[storageKey] ?? [];
  selectionPreview.textContent = page.quote || "Select text on the page to save a quote, or write a note below.";
  download.disabled = entries.length === 0;
  updateSave();
}

function updateSave() {
  save.disabled = saving || !page || !(page.quote || note.value.trim());
}

/** Highlights the exact live selection only when it still matches the saved quote. */
function markSelection(quote, source) {
  if (location.href !== source) return false;
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed || selection.toString().trim() !== quote || !CSS.highlights) return false;
  const key = "readie-page-notes";
  let marks = CSS.highlights.get(key);
  if (!marks) {
    marks = new Highlight();
    CSS.highlights.set(key, marks);
  }
  marks.add(selection.getRangeAt(0).cloneRange());
  return true;
}

note.addEventListener("input", updateSave);
save.addEventListener("click", async () => {
  if (!page || saving) return;
  saving = true;
  save.disabled = true;
  try {
    const item = { quote: page.quote, note: note.value.trim() };
    const next = [...entries, item];
    await chrome.storage.local.set({ [storageKey]: next });
    entries = next;
    note.value = "";
    download.disabled = false;
    status.textContent = "Saved locally.";
    if (page.quote) {
      try {
        const target = { tabId: page.tabId };
        const [{ result }] = await chrome.scripting.executeScript({ target, func: markSelection, args: [page.quote, page.url] });
        if (result) await chrome.scripting.insertCSS({
          target,
          css: "::highlight(readie-page-notes) { background-color: #fce9a6; color: #202020; }",
        });
      } catch {
        // The source may have navigated since capture. The saved note is still available.
      }
    }
    page.quote = "";
    selectionPreview.textContent = "Reopen Readie Page Notes to capture another selection.";
  } catch {
    status.textContent = "Could not save the page notes. Check available browser storage.";
  } finally {
    saving = false;
    updateSave();
  }
});

download.addEventListener("click", () => {
  if (!page) return;
  const title = page.title.replace(/\s+/g, " ").trim();
  const markdown = [`# ${title}`, `[Open original source](${page.url.replace(/\(/g, "%28").replace(/\)/g, "%29")})`, ...entries.flatMap(({ quote, note: body }) => [
    quote && quote.split(/\r?\n/).map((line) => "> " + line).join("\n"),
    body,
  ])].filter(Boolean).join("\n\n");
  const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `Readie - ${title.replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0, 65) || "Page"}.md`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

openPage().catch(() => {
  selectionPreview.textContent = "Readie cannot read this tab. Try a normal web page with text selected.";
});
