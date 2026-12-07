import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { devices, expect, test, type Page } from "@playwright/test";

const SAMPLE = path.join(process.cwd(), "tests/fixtures/sample.pdf");

// Screen rectangle of a phrase inside the text layer (from the same DOM the selection uses).
async function phraseRect(page: Page, phrase: string) {
  return page.evaluate((text) => {
    for (const span of Array.from(document.querySelectorAll<HTMLElement>(".rd-textlayer span"))) {
      const node = span.firstChild;
      const at = span.textContent?.indexOf(text) ?? -1;
      if (node && at >= 0) {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + text.length);
        const r = range.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      }
    }
    return null;
  }, phrase);
}

// Drags the mouse across a phrase, like a person selecting it.
async function selectPhrase(page: Page, phrase: string) {
  const rect = await phraseRect(page, phrase);
  expect(rect, `"${phrase}" should be on screen`).not.toBeNull();
  const y = (rect!.top + rect!.bottom) / 2;
  await page.mouse.move(rect!.left + 1, y);
  await page.mouse.down();
  await page.mouse.move(rect!.right - 1, y, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole("toolbar", { name: "Selected text" })).toBeVisible();
}

async function stored<T>(page: Page, store: string): Promise<T[]> {
  return page.evaluate(
    (name) =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open("readie-reader");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains(name)) return resolve([]);
          const all = db.transaction(name).objectStore(name).getAll();
          all.onsuccess = () => resolve(all.result);
          all.onerror = () => reject(all.error);
        };
      }),
    store,
  ) as Promise<T[]>;
}

async function openSample(page: Page) {
  await page.locator("input[type=file]").first().setInputFiles(SAMPLE);
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();
}

const notesPanel = (page: Page) => page.getByRole("region", { name: "Notes" });
const notesPage = (page: Page) => notesPanel(page).getByRole("textbox", { name: "Your notes" });
const savedNotes = async (page: Page) => (await stored<{ text: string }>(page, "notebooks"))[0]?.text ?? "";

/** Selects a phrase and chooses Note: the passage is quoted in the notes, then you write after it. It saves itself. */
async function writeNote(page: Page, phrase: string, text: string) {
  await selectPhrase(page, phrase);
  await page.getByRole("button", { name: "Note", exact: true }).click();
  await expect(notesPage(page)).toBeFocused();
  await page.keyboard.type(text);
  await expect.poll(() => savedNotes(page)).toContain(text);
}

test.beforeEach(async ({ page }, info) => {
  // The guided tour opens by itself for new users; most tests start as returning users.
  if (!info.title.includes("tour")) await page.addInitScript(() => localStorage.setItem("readie:tour-done", "true"));
  if (!info.title.includes("desktop reference workspace")) {
    await page.addInitScript(() => {
      localStorage.setItem("readie:notes-open", "true");
      localStorage.setItem("readie:workspace-research-open", "false");
    });
  }
  if (!info.title.includes("good notes")) await page.addInitScript(() => localStorage.setItem("readie:notes-guide-seen", "true"));
  await page.goto("http://localhost:5175/app/");
  await page.evaluate(() => {
    localStorage.clear();
    return indexedDB.databases().then((dbs) => dbs.forEach((d) => d.name && indexedDB.deleteDatabase(d.name)));
  });
  await page.reload();
});

test("downloads a library backup and restores the documents, marks and notes in an empty profile", async ({ page, browser }, info) => {
  await openSample(page);
  await selectPhrase(page, "quick brown");
  await page.getByRole("button", { name: "Highlight yellow" }).click();
  await writeNote(page, "friction acts", "A note to restore.");
  await page.getByRole("button", { name: "More", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /Download library backup/ }).click();
  const file = info.outputPath("library.zip");
  await (await download).saveAs(file);

  const profile = await browser.newContext();
  try {
    const fresh = await profile.newPage();
    await fresh.addInitScript(() => localStorage.setItem("readie:tour-done", "true"));
    await fresh.goto("http://localhost:5175/app/");
    await expect(fresh.getByRole("button", { name: "Restore library backup" })).toBeEnabled();
    await fresh.getByLabel("Choose a Readie library backup").setInputFiles(file);
    await expect(fresh.locator(".rd-highlight").first()).toBeVisible();
    await expect.poll(() => savedNotes(fresh)).toContain("A note to restore.");
    await fresh.reload();
    await expect(fresh.locator(".rd-highlight").first()).toBeVisible();
  } finally {
    await profile.close();
  }
});

test("imports two versions and exports the library as a portable ZIP", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  const buffer = fs.readFileSync(SAMPLE);
  await page.getByLabel("Import PDF", { exact: true }).setInputFiles([
    { name: "Review.pdf", mimeType: "application/pdf", buffer },
    { name: "Review.pdf", mimeType: "application/pdf", buffer },
  ]);
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();
  await page.getByRole("button", { name: "Documents", exact: true }).click();
  await expect(page.getByRole("menuitemradio", { name: /Review/ })).toHaveCount(2);
  await expect(page.getByRole("menuitem", { name: /Download library/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "More", exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /Download library backup/ }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/^Readie-Library-.*\.zip$/);
  const zip = await JSZip.loadAsync(fs.readFileSync((await download.path())!));
  expect(await zip.file("Documents/1 - Review.pdf")?.async("nodebuffer")).toEqual(buffer);
  expect(await zip.file("Documents/2 - Review.pdf")?.async("nodebuffer")).toEqual(buffer);
  expect((await zip.file("Readie Notes.pdf")?.async("string"))?.startsWith("%PDF-")).toBe(true);
  const snapshot = JSON.parse((await zip.file("Restore in Readie.readie-backup")?.async("string"))!);
  expect(snapshot.data.readerFiles).toHaveLength(2);
});

test("saves a Canva source and opens the original from document info", async ({ page }) => {
  await page.getByRole("button", { name: "Open link" }).click();
  await page.getByLabel("Web link").fill("https://www.canva.com/design/example/view");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.locator(".rd-textlayer")).toContainText("Open the original Canva design");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Document info" }).click();
  await expect(page.getByRole("link", { name: "Open original source" })).toHaveAttribute("href", "https://www.canva.com/design/example/view");
});

test("keeps typed hyperlinks and media addresses accessible after import", async ({ page }) => {
  const source = "https://example.com/video.mp4";
  await page.getByLabel("Upload source files", { exact: true }).setInputFiles({
    name: "Article.html", mimeType: "text/html",
    buffer: Buffer.from(`<article><p><a href="https://example.com/guide">Guide</a></p><video src="${source}"></video></article>`),
  });
  await expect(page.locator(".rd-textlayer")).toContainText("Media from the source");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Document info" }).click();
  await expect(page.getByRole("link", { name: source })).toHaveAttribute("href", source);
  await expect(page.getByRole("link", { name: "https://example.com/guide" })).toBeVisible();
});

// ---------------------------------------------------------------- selection and highlights

test("dragging across words selects exactly those words and highlights them", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "quick brown");
  await page.getByRole("button", { name: "Highlight yellow" }).click();

  await expect(page.locator(".rd-highlight").first()).toBeVisible();
  const saved = await stored<{ quote: string; page: number; color: string }>(page, "highlights");
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ quote: "quick brown", page: 1, color: "yellow" });

  await page.reload();
  await expect(page.locator(".rd-highlight").first()).toBeVisible();
  const again = await phraseRect(page, "quick brown");
  const box = (await page.locator(".rd-highlight").first().boundingBox())!;
  expect(Math.abs(box.x - again!.left)).toBeLessThan(1);
  expect(Math.abs(box.width - (again!.right - again!.left))).toBeLessThanOrEqual(1);
});

// Helvetica 14pt from x = 72pt; where each phrase is printed follows from Helvetica's published letter
// widths (Adobe AFM). The sample PDF has no kerning or spacing tricks. Positions in points.
const PRINTED = [
  { phrase: "quick brown", from: 72 + (2001 * 14) / 1000, to: 72 + (7336 * 14) / 1000 },
  { phrase: "friction acts", from: 72 + (15506 * 14) / 1000, to: 72 + (20563 * 14) / 1000 },
];

for (const { phrase, from, to } of PRINTED) {
  test(`the selection and highlight sit exactly on the printed words: "${phrase}"`, async ({ page }) => {
    await openSample(page);
    const expected = async () => {
      const box = (await page.locator('[data-page="1"]').boundingBox())!;
      const scale = box.width / 612;
      return { left: box.x + from * scale, right: box.x + to * scale };
    };
    await expect
      .poll(async () => {
        const r = (await phraseRect(page, phrase))!;
        const e = await expected();
        return Math.max(Math.abs(r.left - e.left), Math.abs(r.right - e.right));
      })
      // Within 1.5 px (a small fraction of one letter): browser builds round sub-pixel text a little
      // differently, and the highlight band is padded by half a pixel each side so words join smoothly.
      .toBeLessThan(1.5);
    await selectPhrase(page, phrase);
    await page.getByRole("button", { name: "Highlight yellow" }).click();
    // The highlight covers exactly the selected text (its band reaches half a pixel past each end so
    // neighbouring words join without seams); where that text sits on the page is checked just above.
    const box = (await page.locator(".rd-highlight").first().boundingBox())!;
    const text = (await phraseRect(page, phrase))!;
    expect(Math.abs(box.x - text.left)).toBeLessThan(1);
    expect(Math.abs(box.x + box.width - text.right)).toBeLessThan(1);
    expect((await stored<{ quote: string }>(page, "highlights"))[0]?.quote).toBe(phrase);
  });
}

// Courier 12pt: every letter is 7.2pt wide. "code = x + y * z;" starts at x = 72pt on page 2.
test("monospace text is exact too", async ({ page }) => {
  await openSample(page);
  if (await page.getByRole("button", { name: "Show pages" }).isVisible()) await page.getByRole("button", { name: "Show pages" }).click();
  await page.getByRole("button", { name: "Go to page 2" }).click();
  await expect(page.locator('[data-page="2"]')).toBeInViewport();
  const expected = async () => {
    const box = (await page.locator('[data-page="2"]').boundingBox())!;
    const scale = box.width / 612;
    return { left: box.x + (72 + 7 * 7.2) * scale, right: box.x + (72 + 12 * 7.2) * scale };
  };
  await expect
    .poll(async () => {
      const r = await phraseRect(page, "x + y");
      if (!r) return 99;
      const e = await expected();
      return Math.max(Math.abs(r.left - e.left), Math.abs(r.right - e.right));
    })
    .toBeLessThan(1);
  await selectPhrase(page, "x + y");
  await page.getByRole("button", { name: "Highlight pink" }).click();
  expect((await stored<{ quote: string; page: number }>(page, "highlights"))[0]).toMatchObject({ quote: "x + y", page: 2 });
});

test("a highlight sits under the ink: the letters stay black", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "quick brown");
  await page.getByRole("button", { name: "Highlight yellow" }).click();
  await page.mouse.click(5, 300); // close any bar
  const box = (await page.locator(".rd-highlight").first().boundingBox())!;
  const shot = await page.screenshot({ clip: box });
  // Read the pixels of what is actually on screen inside the highlight.
  const stats = await page.evaluate(async (base64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${base64}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, img.width, img.height);
    let darkest = 255;
    let yellow = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
      darkest = Math.min(darkest, (r + g + b) / 3);
      if (r > 220 && g > 200 && b < 190) yellow++;
    }
    return { darkest, yellowShare: yellow / (data.length / 4) };
  }, shot.toString("base64"));
  expect(stats.darkest).toBeLessThan(60); // text is still (near) black
  expect(stats.yellowShare).toBeGreaterThan(0.3); // and the paper around it is yellow
});

test("clicking a highlight never changes or removes it; only the eraser removes it", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "lazy dog");
  await page.getByRole("button", { name: "Highlight green" }).click();
  await expect(page.locator(".rd-highlight").first()).toBeVisible();

  const r = (await phraseRect(page, "lazy"))!;
  await page.mouse.click(r.left + 4, (r.top + r.bottom) / 2);
  await expect(page.getByRole("toolbar", { name: "Mark" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await expect(page.locator(".rd-highlight").first()).toBeVisible();
  await expect.poll(async () => (await stored(page, "highlights")).length).toBe(1);

  // The eraser (rubber) passes over it: gone.
  await page.keyboard.press("e");
  await page.mouse.move(r.left - 6, (r.top + r.bottom) / 2);
  await page.mouse.down();
  await page.mouse.move(r.right + 30, (r.top + r.bottom) / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator(".rd-highlight")).toHaveCount(0);
  await expect.poll(async () => (await stored(page, "highlights")).length).toBe(0);
});

test("the highlighter marks a selection, and also draws freely like a marker where there is no text", async ({ page }) => {
  await openSample(page);
  await page.locator(".rd-segmented--tools").getByRole("button", { name: "Highlight" }).click();
  // Its own upward-arrow cursor, not the text cursor.
  expect(await page.locator(".rd-textlayer span").first().evaluate((e) => getComputedStyle(e).cursor)).toContain("data:image/svg+xml");
  const box = (await page.locator('[data-page="1"]').boundingBox())!;
  const y = box.y + 30;
  await page.mouse.move(box.x + 20, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + 20 + i * 20, y + (i % 2));
  await page.mouse.up();
  await expect.poll(async () => (await stored<{ tool: string }>(page, "drawings")).map((d) => d.tool)).toEqual(["marker"]);
});

test("double-clicking a word selects it; clicking empty paper clears the selection", async ({ page }) => {
  await openSample(page);
  const r = (await phraseRect(page, "friction"))!;
  await page.mouse.dblclick(r.left + (r.right - r.left) / 2, (r.top + r.bottom) / 2);
  await expect(page.getByRole("toolbar", { name: "Selected text" })).toBeVisible();
  expect(await page.evaluate(() => window.getSelection()?.toString().trim())).toBe("friction");

  const paper = (await page.locator('[data-page="1"]').boundingBox())!;
  await page.mouse.click(paper.x + 30, paper.y + 400); // blank paper below the text, on screen
  await expect(page.getByRole("toolbar", { name: "Selected text" })).toHaveCount(0);
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
});

test("a selection across two pages gives one highlight per page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1600 });
  await openSample(page);
  const from = await phraseRect(page, "Momentum");
  const to = await phraseRect(page, "Second page");
  await page.mouse.move(from!.left + 1, (from!.top + from!.bottom) / 2);
  await page.mouse.down();
  await page.mouse.move(to!.right - 1, (to!.top + to!.bottom) / 2, { steps: 12 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Highlight blue" }).click();
  await expect(page.locator('[data-page="1"] .rd-highlight').first()).toBeVisible();
  await expect(page.locator('[data-page="2"] .rd-highlight').first()).toBeVisible();
  const saved = await stored<{ page: number; quote: string }>(page, "highlights");
  expect(saved.map((h) => h.page).sort()).toEqual([1, 2]);
  expect(saved.find((h) => h.page === 1)?.quote.startsWith("Momentum")).toBe(true);
});

// ---------------------------------------------------------------- quality and zoom

test.describe("on a Retina screen", () => {
  test.use({ deviceScaleFactor: 2 });
  test("pages are drawn at the screen's full sharpness", async ({ page }) => {
    await openSample(page);
    await expect
      .poll(() =>
        page.locator('[data-page="1"] canvas').evaluate((c: HTMLCanvasElement) => c.width / c.getBoundingClientRect().width),
      )
      .toBeGreaterThan(1.95);
  });
});

test("Fit width fits the page; zoom buttons, keys and pinch change it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSample(page);
  const area = page.locator(".rd-pages");
  expect(await area.evaluate((el) => el.scrollWidth > el.clientWidth + 1)).toBe(false);
  const fitChecked = async () => {
    await page.getByRole("button", { name: "Zoom and layout" }).click();
    const checked = await page.getByRole("menuitemradio", { name: "Fit width" }).getAttribute("aria-checked");
    await page.keyboard.press("Escape");
    return checked === "true";
  };
  expect(await fitChecked()).toBe(true);
  const zoomValue = async () => Number((await page.locator(".rd-zoom-value").innerText()).replace("%", ""));
  const start = await zoomValue();

  await page.getByRole("button", { name: "Zoom in" }).click();
  expect(await fitChecked()).toBe(false);
  expect(await zoomValue()).toBeGreaterThan(start);

  // The zoom menu picks an exact size, and Fit width again.
  await page.getByRole("button", { name: "Zoom and layout" }).click();
  await page.getByRole("menuitemradio", { name: "200%" }).click();
  await expect.poll(zoomValue).toBe(200);

  await page.keyboard.press("Control+0");
  expect(await fitChecked()).toBe(true);
  await page.keyboard.press("Control+-");
  await expect.poll(zoomValue).toBeLessThan(start);
  await page.keyboard.press("Control+0");

  // A trackpad pinch arrives as Ctrl + wheel.
  const box = (await page.locator('[data-page="1"]').boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 200);
  await page.keyboard.down("Control");
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -40);
  await page.keyboard.up("Control");
  await expect.poll(zoomValue).toBeGreaterThan(start + 20);
  // The pinch becomes a fixed zoom when the fingers stop (a moment later).
  await expect.poll(fitChecked).toBe(false);
});

// ---------------------------------------------------------------- notes

test("notes are one free page: write your thoughts anywhere, and Note quotes a passage where you are writing", async ({ page }) => {
  await openSample(page);
  const notes = notesPage(page);
  await notes.click();
  await page.keyboard.type("First impressions: a short primer.");
  await expect.poll(() => savedNotes(page)).toBe("<p>First impressions: a short primer.</p>");
  await expect(page.getByRole("button", { name: /^Save/ })).toHaveCount(0);

  // Note from the page quotes the passage after what you wrote, and you keep typing below it.
  await writeNote(page, "friction acts", "Which friction model?");
  await expect(notes).toHaveText("First impressions: a short primer.“friction acts” (p. 1)Which friction model?");
  await expect(notes.locator("p.nq")).toHaveText("“friction acts” (p. 1)");

  // It is all still there after a reload, as one document.
  await page.reload();
  await expect(notesPage(page)).toHaveText("First impressions: a short primer.“friction acts” (p. 1)Which friction model?");
  await expect(notesPanel(page).locator(".rd-notes-foot")).toHaveCount(0);
  await expect(page.locator(".rd-note")).toHaveCount(0); // no cards
});

test("the notes folder option is for the desktop app only; the web app does not offer it", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menuitem", { name: "Intro and tour" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Notes folder…" })).toHaveCount(0);
  await page.keyboard.press("Escape");
});

test("the docked notes panel stretches from its left edge and keeps its width", async ({ page }) => {
  await openSample(page);
  const panel = page.locator(".rd-panel--docked");
  const before = (await panel.boundingBox())!.width;
  const edge = (await page.getByRole("separator", { name: "Resize notes" }).boundingBox())!;
  await page.mouse.move(edge.x + 4, edge.y + 300);
  await page.mouse.down();
  await page.mouse.move(edge.x - 150, edge.y + 300, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeGreaterThan(before + 100);
  const wide = (await panel.boundingBox())!.width;
  await page.reload();
  await expect.poll(async () => Math.round((await page.locator(".rd-panel--docked").boundingBox())!.width)).toBe(Math.round(wide));
  // The arrow keys resize it too.
  await page.getByRole("separator", { name: "Resize notes" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => Math.round((await page.locator(".rd-panel--docked").boundingBox())!.width)).toBe(Math.round(wide) - 20);
});

test("notes dock at the side or pop out; the floating panel drags anywhere and is remembered", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSample(page);
  await expect(page.locator(".rd-panel--docked")).toBeVisible();
  await page.getByRole("button", { name: "Pop out notes" }).click();
  const panel = notesPanel(page);
  await expect(page.locator(".rd-panel--floating")).toBeVisible();
  const before = (await panel.boundingBox())!;

  const head = page.locator(".rd-panel-head h2");
  const h = (await head.boundingBox())!;
  await page.mouse.move(h.x + 10, h.y + 5);
  await page.mouse.down();
  await page.mouse.move(h.x - 600, h.y + 250, { steps: 10 });
  await page.mouse.up();
  const after = (await panel.boundingBox())!;
  expect(after.x).toBeLessThan(before.x - 550);
  expect(after.y).toBeGreaterThan(before.y + 200);

  await page.getByRole("button", { name: /Move notes panel/ }).press("ArrowRight");
  await expect.poll(async () => (await panel.boundingBox())!.x).toBeGreaterThan(after.x + 15);
  const moved = (await panel.boundingBox())!;

  await page.reload();
  await expect(page.locator(".rd-panel--floating")).toBeVisible();
  const restored = (await notesPanel(page).boundingBox())!;
  expect(Math.abs(restored.x - moved.x)).toBeLessThan(2);
  expect(Math.abs(restored.y - moved.y)).toBeLessThan(2);

  await page.getByRole("button", { name: "Dock notes to the side" }).click();
  await expect(page.locator(".rd-panel--docked")).toBeVisible();
  await page.getByRole("button", { name: "Close notes" }).click();
  await expect(notesPanel(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(notesPanel(page)).toBeVisible();
});

// ---------------------------------------------------------------- markup tools and drawing

test("Underline and Strike-through tools mark dragged text at once, in the chosen color", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "Color: light yellow" }).click();
  await page.getByRole("radio", { name: "light purple" }).click();
  await page.getByRole("button", { name: "Underline", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Underline", exact: true }).first()).toHaveAttribute("aria-pressed", "true");

  const r = (await phraseRect(page, "isolated system"))!;
  await page.mouse.move(r.left + 1, (r.top + r.bottom) / 2);
  await page.mouse.down();
  await page.mouse.move(r.right - 1, (r.top + r.bottom) / 2, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole("toolbar", { name: "Selected text" })).toHaveCount(0);
  await expect.poll(async () => (await stored<{ style: string; color: string; quote: string }>(page, "highlights"))[0]).toMatchObject({
    style: "underline",
    color: "purple",
    quote: "isolated system",
  });

  // The underline sits just below the printed baseline (Helvetica 14pt, baseline at 720pt from the bottom).
  const pageBox = (await page.locator('[data-page="1"]').boundingBox())!;
  const scale = pageBox.width / 612;
  const baseline = pageBox.y + (792 - 720) * scale;
  const line = (await page.locator(".rd-line--underline").first().boundingBox())!;
  const middle = line.y + line.height / 2;
  expect(middle).toBeGreaterThan(baseline);
  expect(middle).toBeLessThan(baseline + 0.25 * 14 * scale);

  // Strike-through from the selection bar crosses the middle of the letters.
  await page.getByRole("button", { name: "Select text" }).click();
  await selectPhrase(page, "not conserved");
  await page.getByRole("toolbar", { name: "Selected text" }).getByRole("button", { name: "Strike through" }).click();
  const strike = (await page.locator(".rd-line--strike").first().boundingBox())!;
  const base3 = pageBox.y + (792 - 680) * scale;
  const strikeMiddle = strike.y + strike.height / 2;
  expect(strikeMiddle).toBeLessThan(base3 - 0.15 * 14 * scale);
  expect(strikeMiddle).toBeGreaterThan(base3 - 0.45 * 14 * scale);
});

test("the selection bar offers nine highlight colors", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "lazy dog");
  const bar = page.getByRole("toolbar", { name: "Selected text" });
  await expect(bar.locator(".rd-swatch")).toHaveCount(9);
  await bar.getByRole("button", { name: "Highlight orange" }).click();
  await expect.poll(async () => (await stored<{ color: string }>(page, "highlights"))[0]?.color).toBe("orange");
});

test("the pen and marker draw strokes that stay after a reload; the eraser rubs them out", async ({ page }) => {
  await openSample(page);
  const box = (await page.locator('[data-page="1"]').boundingBox())!;
  const draw = async (y: number) => {
    await page.mouse.move(box.x + 100, box.y + y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + 100 + i * 15, box.y + y + (i % 2) * 6);
    await page.mouse.up();
  };

  await page.keyboard.press("p");
  await expect(page.getByRole("button", { name: "Pen", exact: true })).toHaveAttribute("aria-pressed", "true");
  await draw(300);
  await page.getByRole("button", { name: "Marker" }).click();
  await draw(360);
  await expect.poll(async () => (await stored<{ tool: string }>(page, "drawings")).map((d) => d.tool).sort()).toEqual(["marker", "pen"]);
  // Drawing never selects text.
  expect(await page.evaluate(() => window.getSelection()?.toString() ?? "")).toBe("");

  await page.reload();
  await expect(page.locator('[data-page="1"] .rd-ink path')).toHaveCount(2);

  // The eraser cuts the pen stroke where it passes (a vertical swipe through its middle): two pieces remain.
  await page.getByRole("button", { name: "Eraser" }).click();
  await page.mouse.move(box.x + 175, box.y + 280);
  await page.mouse.down();
  await page.mouse.move(box.x + 175, box.y + 325, { steps: 10 });
  await page.mouse.up();
  // The pen stroke is cut into pieces where the eraser passed (WebKit may cut the zigzag in more places).
  await expect.poll(async () => (await stored<{ tool: string }>(page, "drawings")).filter((d) => d.tool === "pen").length).toBeGreaterThanOrEqual(2);
  expect((await stored<{ tool: string }>(page, "drawings")).filter((d) => d.tool === "marker")).toHaveLength(1);
  const pens = (await stored<{ tool: string; points: [number, number][] }>(page, "drawings")).filter((d) => d.tool === "pen");
  const scale = box.width / 612;
  const cut = 175 / scale;
  expect(pens.some((d) => Math.max(...d.points.map((q) => q[0])) < cut)).toBe(true);
  expect(pens.some((d) => Math.min(...d.points.map((q) => q[0])) > cut)).toBe(true);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Select text" })).toHaveAttribute("aria-pressed", "true");
});

// ---------------------------------------------------------------- views and info

test("two pages sit close together as separate sheets (not a book): 1  2, then 3", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSample(page);
  await page.getByRole("button", { name: "Two pages" }).click();
  await expect(page.getByRole("button", { name: "Two pages" })).toHaveAttribute("aria-pressed", "true");
  const one = (await page.locator('[data-page="1"]').boundingBox())!;
  const two = (await page.locator('[data-page="2"]').boundingBox())!;
  const three = (await page.locator('[data-page="3"]').boundingBox())!;
  expect(Math.abs(one.y - two.y)).toBeLessThan(1);
  expect(two.x - (one.x + one.width)).toBeGreaterThan(6); // close, but separate sheets
  expect(two.x - (one.x + one.width)).toBeLessThan(14);
  expect(three.y).toBeGreaterThan(one.y + one.height);
  expect(Math.abs(three.x - one.x)).toBeLessThan(1);
  expect(await page.locator(".rd-pages").evaluate((el) => el.scrollWidth > el.clientWidth + 1)).toBe(false);
  await page.reload();
  await expect(page.getByRole("button", { name: "Two pages" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Single page" }).click();
  const after2 = (await page.locator('[data-page="2"]').boundingBox())!;
  expect(after2.y).toBeGreaterThan((await page.locator('[data-page="1"]').boundingBox())!.y + 100);
});

test("Document info shows what the PDF says about itself", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Document info" }).click();
  const info = page.getByRole("dialog", { name: "Document info" });
  await expect(info).toContainText("sample.pdf");
  await expect(info).toContainText("US Letter");
  await expect(info).toContainText("8.50 × 11.00 in");
  await expect(info).toContainText("PDF version");
  await page.keyboard.press("Escape");
  await expect(info).toHaveCount(0);
});

// ---------------------------------------------------------------- dictionary

test("Define shows real dictionary definitions, also for inflected words", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "friction");
  await page.getByRole("button", { name: "Define" }).click();
  const card = page.getByRole("dialog", { name: "Definition" });
  await expect(card).toContainText("the resistance encountered when one body is moved in contact with another");
  await expect(card).toContainText("noun");
  await card.getByRole("button", { name: "Close" }).click();
  await expect(card).toHaveCount(0);

  // Click empty paper to dismiss the bar, as a person would.
  const paper = (await page.locator('[data-page="1"]').boundingBox())!;
  await page.mouse.click(paper.x + 30, paper.y + 400); // blank paper below the text, on screen
  await expect(page.getByRole("toolbar", { name: "Selected text" })).toHaveCount(0);
  // "jumps" is not listed itself; the regular ending is taken off to find "jump".
  await selectPhrase(page, "jumps");
  await page.getByRole("button", { name: "Define" }).click();
  await expect(page.locator(".rd-define-word")).toHaveText("jump");
});

// ---------------------------------------------------------------- find, pages, export

test("find marks every match, counts them and steps through them", async ({ page }) => {
  await openSample(page);
  const find = page.getByRole("searchbox", { name: "Find in document" });
  await find.fill("conserved");
  await expect(page.locator(".rd-find-count")).toHaveText("1 / 2");
  await expect(page.locator(".rd-match")).toHaveCount(2);
  await find.press("Enter");
  await expect(page.locator(".rd-find-count")).toHaveText("2 / 2");
  await page.getByRole("button", { name: "Previous match" }).click();
  await expect(page.locator(".rd-find-count")).toHaveText("1 / 2");
  await find.fill("WORK");
  await expect(page.locator('[data-page="2"] .rd-match')).toHaveCount(2);
  await find.fill("zzzz");
  await expect(page.locator(".rd-find-count")).toHaveText("No results");
  await find.press("Escape");
  await expect(page.locator(".rd-match")).toHaveCount(0);
});

test("page thumbnails jump to a page, show a dot where there are marks, and the page box jumps", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "Show pages" }).click();
  await page.getByRole("button", { name: "Go to page 2" }).click();
  await expect(page.locator('[data-page="2"]')).toBeInViewport();
  await expect(page.getByRole("button", { name: "Go to page 2" })).toHaveAttribute("aria-current", "page");

  await page.getByLabel("Page", { exact: true }).fill("1");
  await page.getByLabel("Page", { exact: true }).press("Enter");
  await expect(page.locator('[data-page="1"]')).toBeInViewport();
  await selectPhrase(page, "lazy dog");
  await page.getByRole("button", { name: "Highlight yellow" }).click();
  await expect(page.getByRole("button", { name: "Go to page 1, has marks" })).toBeVisible();

  await page.getByRole("button", { name: "Hide pages" }).click();
  await expect(page.getByRole("navigation", { name: "Page thumbnails" })).toHaveCount(0);
});

test("the folder lists the documents and switches between them; ⋯ removes one with its notes and removes a PDF with its notes", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "lazy dog");
  await page.getByRole("button", { name: "Highlight yellow" }).click();
  await expect(page.locator(".rd-highlight").first()).toBeVisible();

  await page.locator("input[type=file]").first().setInputFiles({ name: "second.pdf", mimeType: "application/pdf", buffer: fs.readFileSync(SAMPLE) });
  // The name is in the browser tab, not in the toolbar.
  await expect(page).toHaveTitle(/^second — Readie$/);
  await expect(page.locator(".rd-highlight")).toHaveCount(0);

  await page.getByRole("button", { name: "Documents" }).click();
  await expect(page.getByRole("menuitemradio", { name: "second.pdf" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("menuitemradio", { name: "sample.pdf" }).click();
  await expect(page).toHaveTitle(/^sample — Readie$/);
  await expect(page.locator(".rd-highlight").first()).toBeVisible();

  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Remove this document…" }).click();
  await page.getByRole("menuitem", { name: /Click again to remove/ }).click();
  await expect(page).toHaveTitle(/^second — Readie$/);
  await expect.poll(async () => (await stored(page, "highlights")).length).toBe(0);
  expect((await stored<{ name: string }>(page, "readerFiles")).map((f) => f.name)).toEqual(["second.pdf"]);
});

test("a file that is not a PDF is refused and not saved", async ({ page }) => {
  await page.locator("input[type=file]").first().setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("this is not a pdf") });
  await expect(page.getByRole("alertdialog")).toContainText("could not be read as a PDF");
  expect(await stored(page, "readerFiles")).toHaveLength(0);
});

test("the web reader jumps to a page from the toolbar without a footer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await openSample(page);
  await expect(page.getByRole("contentinfo", { name: "Reading status" })).toHaveCount(0);
  const pageNumber = page.getByLabel("Page", { exact: true });
  await pageNumber.fill("2");
  await pageNumber.press("Enter");
  await expect(page.locator('[data-page="2"]')).toBeInViewport();
  await expect(pageNumber).toHaveValue("2");
});

test("it reopens on the page where you stopped", async ({ page }) => {
  await openSample(page);
  if (await page.getByRole("button", { name: "Show pages" }).isVisible()) await page.getByRole("button", { name: "Show pages" }).click();
  await page.getByRole("button", { name: "Go to page 2" }).click();
  await expect(page.getByLabel("Page", { exact: true })).toHaveValue("2");
  await expect.poll(async () => (await stored<{ lastPage: number }>(page, "readerFiles"))[0]?.lastPage).toBe(2);
  await page.reload();
  await expect(page.locator('[data-page="2"]')).toBeInViewport();
  await expect(page.getByLabel("Page", { exact: true })).toHaveValue("2");
});

test("strong colors and black: a strong highlight, a black underline", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: /^Color:/ }).click();
  await page.getByRole("radio", { name: "strong green" }).click();
  await selectPhrase(page, "quick brown");
  await page.getByRole("button", { name: "Highlight green" }).click();
  await expect.poll(async () => (await stored<{ color: string; tone: string }>(page, "highlights"))[0]).toMatchObject({ color: "green", tone: "strong" });
  await expect(page.locator(".rd-highlight").first()).toHaveCSS("background-color", "rgb(95, 211, 143)");

  await page.getByRole("button", { name: /^Color:/ }).click();
  await page.getByRole("radio", { name: "black" }).click();
  await page.mouse.click(5, 300);
  await selectPhrase(page, "isolated system");
  await page.getByRole("toolbar", { name: "Selected text" }).getByRole("button", { name: "Underline" }).click();
  await expect(page.locator(".rd-line--underline").first()).toHaveCSS("background-color", "rgb(29, 29, 31)");
});

test("the eraser removes marks it passes over; Clear page and Clear all clean everything but notes", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "quick brown");
  await page.getByRole("button", { name: "Highlight yellow" }).click();
  await selectPhrase(page, "lazy dog");
  await page.getByRole("button", { name: "Highlight blue" }).click();
  await writeNote(page, "friction acts", "keep me");
  await expect(page.locator(".rd-highlight")).toHaveCount(2);

  // Rub over "quick": that highlight goes, the other stays.
  await page.getByRole("button", { name: "Eraser" }).click();
  const q = (await phraseRect(page, "quick"))!;
  await page.mouse.move(q.left + 5, (q.top + q.bottom) / 2);
  await page.mouse.down();
  await page.mouse.move(q.left + 20, (q.top + q.bottom) / 2, { steps: 3 });
  await page.mouse.up();
  await expect.poll(async () => (await stored<{ quote: string }>(page, "highlights")).map((h) => h.quote)).toEqual(["lazy dog"]);

  // Esc closes the options without leaving the eraser.
  await page.getByRole("button", { name: "Eraser options" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Eraser options" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Eraser", exact: true })).toHaveAttribute("aria-pressed", "true");

  // Clear this page asks twice.
  await page.getByRole("button", { name: "Eraser options" }).click();
  await page.getByRole("radio", { name: "large eraser" }).click();
  await page.getByRole("button", { name: "Clear this page" }).click();
  await page.getByRole("button", { name: "Clear page 1?" }).click();
  await expect.poll(async () => (await stored(page, "highlights")).length).toBe(0);
  expect(await savedNotes(page)).toContain("keep me");

  // Clear all pages removes strokes on every page too.
  if (await page.getByRole("button", { name: "Show pages" }).isVisible()) await page.getByRole("button", { name: "Show pages" }).click();
  await page.getByRole("button", { name: "Go to page 2" }).click();
  await page.getByRole("button", { name: "Pen", exact: true }).click();
  const p2 = (await page.locator('[data-page="2"]').boundingBox())!;
  await page.mouse.move(p2.x + 100, p2.y + 200);
  await page.mouse.down();
  await page.mouse.move(p2.x + 300, p2.y + 220, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await stored(page, "drawings")).length).toBe(1);
  await page.getByRole("button", { name: "Eraser", exact: true }).click();
  await page.getByRole("button", { name: "Eraser options" }).click();
  await page.getByRole("button", { name: "Clear all pages" }).click();
  await page.getByRole("button", { name: "Clear every page?" }).click();
  await expect.poll(async () => (await stored(page, "drawings")).length).toBe(0);
  expect(await savedNotes(page)).toContain("keep me");
});

// ---------------------------------------------------------------- other documents and links

const FIXTURE = (name: string) => path.join(process.cwd(), "tests/fixtures", name);

for (const { file, phrase, mark } of [
  { file: "notes.txt", phrase: "always increases", mark: "isolated system" },
  { file: "outline.md", phrase: "Wave Mechanics", mark: "without carrying matter" },
  { file: "article.html", phrase: "The First Law", mark: "neither created nor destroyed" },
  { file: "sample.docx", phrase: "Essay on Gravitation", mark: "Every mass attracts" },
]) {
  test(`opens ${file} as a readable document that can be marked`, async ({ page }) => {
    await page.locator("input[type=file]").first().setInputFiles(FIXTURE(file));
    await expect(page.locator(".rd-textlayer")).toContainText(phrase);
    await selectPhrase(page, mark);
    await page.getByRole("button", { name: "Highlight yellow" }).click();
    await expect.poll(async () => (await stored<{ quote: string }>(page, "highlights"))[0]?.quote).toBe(mark);
    const files = await stored<{ name: string; sourceType: string }>(page, "readerFiles");
    expect(files[0]?.name).toBe(file);
  });
}

test("an HTML page keeps its article and drops menus and footers", async ({ page }) => {
  await page.locator("input[type=file]").first().setInputFiles(FIXTURE("article.html"));
  await expect(page.locator(".rd-textlayer")).toContainText("Heat flows from hot to cold.");
  await expect(page.locator(".rd-textlayer")).not.toContainText("Home | About");
  await expect(page.locator(".rd-textlayer")).not.toContainText("Copyright");
});

test("picture files are not opened as documents", async ({ page }) => {
  await page.locator("input[type=file]").first().setInputFiles(FIXTURE("sample.png"));
  await expect(page.getByRole("alertdialog")).toContainText("is not a kind of file Readie can open");
  expect(await stored(page, "readerFiles")).toHaveLength(0);
});

test("opens a web link: the page is fetched by the site's own server and marked like any document", async ({ page }) => {
  await page.getByRole("button", { name: "Open link" }).click();
  await page.getByLabel("Web link").fill("http://localhost:5175/__fixtures/article.html");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.locator(".rd-textlayer")).toContainText("The First Law");
  await expect(page).toHaveTitle(/^Thermodynamics Primer — Readie$/);
  const files = await stored<{ sourceType: string; sourceUrl: string }>(page, "readerFiles");
  expect(files[0]).toMatchObject({ sourceType: "web", sourceUrl: "http://localhost:5175/__fixtures/article.html" });
  await selectPhrase(page, "Heat flows");
  await page.getByRole("toolbar", { name: "Selected text" }).getByRole("button", { name: "Underline" }).click();
  await expect(page.locator(".rd-line--underline").first()).toBeVisible();

  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Document info" }).click();
  await expect(page.getByRole("dialog", { name: "Document info" })).toContainText("Web page · http://localhost:5175/__fixtures/article.html");
});

test("a web tab handoff saves PDF marks and opens the same saved copy", async ({ page, context }) => {
  const source = "http://localhost:5175/__fixtures/sample.pdf";
  await page.getByRole("button", { name: "Open link" }).click();
  await page.getByText("Annotate from another tab", { exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Readie bookmark address" })).toHaveValue(/^javascript:/);

  const reader = await context.newPage();
  const handoff = `http://localhost:5175/app/#annotate=${encodeURIComponent(source)}`;
  await reader.goto(handoff);
  const dialog = reader.getByRole("dialog", { name: "Annotate this link in Readie?" });
  await expect(dialog).toContainText(source);
  expect(await stored(reader, "readerFiles")).toHaveLength(0);
  await dialog.getByRole("button", { name: "Open for annotation" }).click();
  await expect(reader.locator(".rd-textlayer").first()).toContainText("quick brown");
  await selectPhrase(reader, "quick brown");
  await reader.getByRole("button", { name: "Highlight yellow" }).click();
  await expect(reader.locator(".rd-highlight").first()).toBeVisible();
  await expect.poll(() => stored(reader, "readerFiles")).toHaveLength(1);

  const reopened = await context.newPage();
  await reopened.route("**/api/fetch?**", (route) => route.abort());
  await reopened.goto(handoff);
  await reopened.getByRole("button", { name: "Open for annotation" }).click();
  await expect(reopened.locator(".rd-highlight").first()).toBeVisible();
  expect(await stored(reopened, "readerFiles")).toHaveLength(1);
});

test("phones receive a handoff while tablets can open the reader", async ({ browser, browserName }) => {
  for (const device of ["iPhone 13", "iPad Mini"] as const) {
    const context = await browser.newContext({ ...devices[device], isMobile: browserName !== "firefox" });
    try {
      const screen = await context.newPage();
      await screen.goto("http://localhost:5175/app/");
      if (device === "iPhone 13") {
        await expect(screen.getByRole("heading", { name: "Open Readie on a bigger screen" })).toBeVisible();
        await expect(screen.getByRole("button", { name: "Open link" })).toHaveCount(0);
      } else {
        await expect(screen.getByRole("navigation", { name: "Workspace views" })).toBeVisible();
      }
    } finally {
      await context.close();
    }
  }
});

test("searches the library, saves a document, and resumes reading", async ({ page }) => {
  await openSample(page);
  const navigation = page.getByRole("navigation", { name: "Workspace views" });
  await navigation.getByRole("button", { name: "Library" }).click();
  await expect(page.getByRole("heading", { name: "Library", exact: true })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search library" }).fill("sample");
  await page.getByRole("button", { name: "Save sample", exact: true }).click();
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await expect(page.getByRole("button", { name: "sample", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "sample", exact: true }).click();
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();
});

for (const entry of ["file", "link", "sample"] as const) {
  test(`a first-time iPhone reader opens a ${entry} from the start screen`, async ({ browser, browserName }) => {
    // Firefox supports the viewport and touch input, while its context cannot emulate mobile layout.
    const context = await browser.newContext({ ...devices["iPhone 13"], userAgent: devices["Desktop Safari"].userAgent, isMobile: browserName !== "firefox" });
    try {
      const phone = await context.newPage();
      await phone.goto("http://localhost:5175/app/");
      await expect(phone.getByRole("dialog", { name: /Tour:/ })).toHaveCount(0);
      const start = phone.getByRole("main");
      await expect(start.getByText("Open file", { exact: true })).toBeInViewport({ ratio: 1 });
      await expect(start.getByRole("button", { name: "Open link" })).toBeInViewport({ ratio: 1 });
      await expect(start.getByRole("button", { name: "Try a sample paper" })).toBeInViewport({ ratio: 1 });

      if (entry === "file") {
        const picker = phone.waitForEvent("filechooser");
        await start.getByLabel("Import PDF", { exact: true }).tap();
        await (await picker).setFiles(SAMPLE);
      } else if (entry === "link") {
        await start.getByRole("button", { name: "Open link" }).tap();
        await start.getByLabel("Web link").fill("http://localhost:5175/__fixtures/sample.pdf");
        await start.getByRole("button", { name: "Open", exact: true }).tap();
      } else {
        await start.getByRole("button", { name: "Try a sample paper" }).tap();
      }

      await expect(phone.locator(".rd-textlayer span").first()).toBeVisible();
      await expect(phone.getByRole("button", { name: "Notes", exact: true })).toHaveAttribute("aria-pressed", "false");
      if (entry !== "sample") await expect(phone.locator(".rd-textlayer").first()).toContainText("quick brown");
    } finally {
      await context.close();
    }
  });
}

test("opens files, links and sample with IndexedDB missing and backs up session notes", async ({ browser, browserName }) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({ ...devices["iPhone 13"], userAgent: devices["Desktop Safari"].userAgent, isMobile: browserName !== "firefox" });
  try {
    await context.addInitScript(() => {
      Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: undefined });
      localStorage.setItem("readie:notes-guide-seen", "true");
    });
    const phone = await context.newPage();
    await phone.goto("http://localhost:5175/app/");
    await expect(phone.getByText("Browser storage is unavailable.", { exact: false })).toBeVisible();
    const picker = phone.waitForEvent("filechooser");
    await phone.getByRole("main").getByLabel("Import PDF", { exact: true }).tap();
    await (await picker).setFiles(SAMPLE);
    await expect(phone.locator(".rd-textlayer").first()).toContainText("quick brown");
    await phone.getByRole("button", { name: "Notes", exact: true }).tap();
    await notesPage(phone).fill("Temporary notes worth keeping");

    await expect(phone.getByRole("contentinfo", { name: "Reading status" })).toHaveCount(0);
    await phone.getByRole("button", { name: "More", exact: true }).tap();
    const [download] = await Promise.all([
      phone.waitForEvent("download"),
      phone.getByRole("menuitem", { name: /Download library backup/ }).tap(),
    ]);
    const zip = await JSZip.loadAsync(fs.readFileSync((await download.path())!));
    const backup = await zip.file("Restore in Readie.readie-backup")?.async("string");
    expect(backup).toContain("Temporary notes worth keeping");

    await phone.reload();
    await expect(phone.getByRole("main").getByRole("button", { name: "Try a sample paper" })).toBeVisible();
    await phone.getByRole("main").getByRole("button", { name: "Open link" }).tap();
    await phone.getByLabel("Web link").fill("http://localhost:5175/__fixtures/sample.pdf");
    await phone.getByRole("button", { name: "Open", exact: true }).tap();
    await expect(phone.locator(".rd-textlayer").first()).toContainText("quick brown");

    await phone.reload();
    await phone.getByRole("main").getByRole("button", { name: "Try a sample paper" }).tap();
    await expect(phone.locator(".rd-textlayer span").first()).toBeVisible();
  } finally {
    await context.close();
  }
});

test("opens and reopens a PDF when browser persistence is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(AbortSignal.prototype, "throwIfAborted", { configurable: true, value: undefined });
    if (navigator.storage) {
      Object.defineProperty(navigator.storage, "persist", {
        configurable: true,
        value: () => { throw new Error("Persistent storage is unavailable"); },
      });
    }
  });
  await page.reload();
  await openSample(page);
  await expect(page.locator(".rd-textlayer").first()).toContainText("quick brown");
  await page.reload();
  await expect(page.locator(".rd-textlayer").first()).toContainText("quick brown");
});

test("opens a PDF link on a phone-sized viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.getByRole("button", { name: "Open link" }).click();
  await page.getByLabel("Web link").fill("http://localhost:5175/__fixtures/sample.pdf");
  const submit = page.getByRole("button", { name: "Open", exact: true });
  await expect(submit).toBeInViewport({ ratio: 1 });
  await submit.click();
  await expect(page.locator(".rd-textlayer").first()).toContainText("quick brown");
});

test("a link that cannot be opened says why", async ({ page }) => {
  await page.getByRole("button", { name: "Open link" }).click();
  await page.getByLabel("Web link").fill("http://localhost:5175/__fixtures/missing.html");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByRole("alertdialog")).toContainText("error");
  expect(await stored(page, "readerFiles")).toHaveLength(0);
});

// ---------------------------------------------------------------- downloads

async function pdfText(bytes: Buffer): Promise<{ pages: number; text: string[] }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
  const text: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    text.push(content.items.map((i) => ("str" in i ? i.str : "")).join(" "));
  }
  return { pages: doc.numPages, text };
}

test("downloads: notes as PDF, Word and for Google Docs; the document with or without marks", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "quick brown");
  await page.getByRole("button", { name: "Highlight yellow" }).click();
  await writeNote(page, "friction acts", "Check the friction model");
  await page.getByRole("button", { name: "Pen", exact: true }).click();
  const box = (await page.locator('[data-page="1"]').boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + 400);
  await page.mouse.down();
  await page.mouse.move(box.x + 300, box.y + 420, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await stored(page, "drawings")).length).toBe(1);
  await page.getByRole("button", { name: "Select text" }).click();

  const download = async (label: string) => {
    await page.getByRole("button", { name: "Download", exact: true }).click();
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: new RegExp(label) }).click()]);
    return { name: file.suggestedFilename(), bytes: fs.readFileSync((await file.path())!) };
  };

  const annotated = await download("with my marks");
  expect(annotated.name).toBe("sample (annotated).pdf");
  const read = await pdfText(annotated.bytes);
  expect(read.pages).toBeGreaterThan(3); // the 3 pages plus the notes appendix
  expect(read.text.slice(3).join(" ")).toContain("Notes and annotations");
  expect(read.text.slice(3).join(" ")).toContain("Check the friction model");
  expect(read.text[0]).toContain("quick brown"); // the original text is still there, under the marks

  const original = await download("as imported");
  expect(original.name).toBe("sample.pdf");
  expect((await pdfText(original.bytes)).pages).toBe(3);

  const notesPdf = await download("Notes as PDF");
  expect(notesPdf.name).toBe("sample - notes.pdf");
  const notesText = (await pdfText(notesPdf.bytes)).text.join(" ");
  expect(notesText).toContain("Check the friction model");
  expect(notesText).toContain("friction acts");

  for (const label of ["Notes as Word", "Notes for Google Docs"]) {
    const word = await download(label);
    expect(word.name).toBe("sample - notes.docx");
    expect(word.bytes.subarray(0, 2).toString("latin1")).toBe("PK"); // a .docx is a zip
    expect(word.bytes.includes(Buffer.from("word/document.xml"))).toBe(true);
  }
});

test("it never talks to another website (the dictionary comes from its own site)", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    const { protocol, hostname } = new URL(request.url());
    const local = hostname === "localhost" || hostname === "127.0.0.1";
    if (!local && protocol !== "data:" && protocol !== "blob:") outside.push(request.url());
  });
  await openSample(page);
  await writeNote(page, "friction acts", "offline check");
  await selectPhrase(page, "friction");
  await page.getByRole("button", { name: "Define" }).click();
  await expect(page.getByRole("dialog", { name: "Definition" })).toContainText("resistance");
  await page.waitForLoadState("networkidle");
  expect(outside).toEqual([]);
});

// ---------------------------------------------------------------- appearance and small screens

/** True when the first page of a PDF has the dark-mode layer (a "difference" blend over the page). */
async function isDarkPdf(bytes: Buffer): Promise<boolean> {
  const { PDFDocument, PDFDict, PDFName } = await import("pdf-lib");
  const doc = await PDFDocument.load(bytes);
  const states = doc.getPage(0).node.Resources()?.lookupMaybe(PDFName.of("ExtGState"), PDFDict);
  return !!states && states.values().some((v) => String(doc.context.lookup(v, PDFDict).get(PDFName.of("BM"))) === "/Difference");
}

test("downloads follow the mode: in dark mode the PDF is dark and black ink is shown as white", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("readie:theme", '"dark"'));
  await page.reload();
  await openSample(page);
  await page.getByRole("button", { name: /^Color:/ }).click();
  await expect(page.getByRole("radio", { name: "white" })).toBeVisible();
  await page.getByRole("radio", { name: "white" }).click();
  await selectPhrase(page, "lazy dog");
  await page.getByRole("toolbar", { name: "Selected text" }).getByRole("button", { name: "Underline" }).click();
  await expect.poll(async () => (await stored<{ color: string }>(page, "highlights"))[0]?.color).toBe("black");
  const download = async (label: string) => {
    await page.getByRole("button", { name: "Download", exact: true }).click();
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: new RegExp(label) }).click()]);
    return isDarkPdf(fs.readFileSync((await file.path())!));
  };
  expect(await download("with my marks")).toBe(true);
  expect(await download("Notes as PDF")).toBe(true);
  // Switch back to light: downloads are light again.
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitemradio", { name: "Light" }).click();
  await page.keyboard.press("Escape");
  expect(await download("with my marks")).toBe(false);
});

test("pure black and white: dark mode turns the document black with white text", async ({ page }) => {
  await openSample(page);
  await expect(page.locator(".rd-page").first()).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator(".rd-page").first()).toHaveCSS("filter", /invert\(1\)/);
  await page.reload();
  await expect(page.locator(".rd-page").first()).toHaveCSS("filter", /invert\(1\)/);
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitemradio", { name: "Light" }).click();
  await expect(page.locator(".rd-page").first()).toHaveCSS("filter", "none");
});

test("on a narrow window the toolbar folds up: one tool menu, a search button, and Download in ⋯", async ({ page }) => {
  await page.setViewportSize({ width: 680, height: 800 });
  await openSample(page);
  await expect(page.getByRole("group", { name: "Markup tools" })).toBeHidden();
  await page.getByRole("button", { name: /^Tool: Select text/ }).click();
  await page.getByRole("menuitemradio", { name: /Highlight/ }).click();
  await expect(page.getByRole("button", { name: /^Tool: Highlight/ })).toBeVisible();

  await page.getByRole("button", { name: "Find in document" }).click();
  await page.keyboard.type("friction");
  await expect(page.getByRole("searchbox", { name: "Find in document" })).toBeVisible();
  await expect(page.locator(".rd-match").first()).toBeVisible();

  await expect(page.getByRole("button", { name: "Download", exact: true })).toBeHidden();
  await page.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menuitem", { name: "Notes as PDF" })).toBeVisible();
  // Nothing sticks out past the right edge (the message names whatever does).
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 0.5 && getComputedStyle(el).position !== "fixed")
      .slice(0, 6)
      .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} → ${Math.round(el.getBoundingClientRect().right)}`),
  );
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(scroll, `sticks out: ${wide.join(", ")}`).toBeLessThanOrEqual(0);
});

test("the website explains the app, opens the web app, shows install steps, and links to the public repository", async ({ page }) => {
  await page.goto("http://localhost:5179/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Read closely");
  await expect(page.locator(".actions").first().getByRole("link", { name: "Start reading" })).toHaveAttribute("href", "/app/");
  await expect(page.getByRole("heading", { name: "Add to Home Screen or Dock" })).toBeVisible();
  // A drawn scene, not a screenshot of the reader, and no emoji; the intro video lives in the reader, not on the site.
  await expect(page.getByRole("img", { name: /Illustration: a document page/ })).toBeVisible();
  await expect(page.locator('img[src*="reader-"]')).toHaveCount(0);
  await expect(page.locator("video")).toHaveCount(0);
  expect(await page.evaluate(() => /\p{Emoji_Presentation}/u.test(document.body.innerText))).toBe(false);
  await expect(page.getByText("File → Add to Dock")).toBeVisible();
  await expect(page.getByRole("link", { name: "View on GitHub" })).toHaveAttribute("href", "https://github.com/wmutesa/readie-the-reader");
  await expect(page.locator("#privacy")).toContainText("Cloudflare Worker");
  // Readie installs right from the site: its own manifest opens the reader (app.html), and links to the
  // reader open in a new tab.
  const manifest = await (await page.request.get("http://localhost:5179/site.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "Readie", display: "standalone", start_url: "/app/", scope: "/app/" });
  await expect(page.getByRole("button", { name: "Install Readie" })).toBeVisible();
  await expect(page.locator("a[data-reader]:not([target=_blank])")).toHaveCount(0);
});

test("the website's top bar has links, a Features menu and actions; the footer has link columns and a theme switch", async ({ page }) => {
  await page.goto("http://localhost:5179/");
  const features = page.getByRole("button", { name: "Product" });
  const mega = page.locator("#mega-features");
  await expect(mega).toBeHidden();
  await features.click();
  await expect(mega).toBeVisible();
  await expect(features).toHaveAttribute("aria-expanded", "true");
  await expect(mega.getByRole("link", { name: /Notes like a page of thoughts/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(mega).toBeHidden();
  for (const name of ["How it works", "Privacy", "FAQ"]) await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name })).toBeVisible();
  // The sun sits exactly in the middle of the small switch.
  const sw = (await page.getByRole("button", { name: "Switch to dark mode" }).boundingBox())!;
  const sun = (await page.locator(".theme-switch .sun").boundingBox())!;
  expect(Math.abs(sun.x + sun.width / 2 - (sw.x + sw.width / 2))).toBeLessThan(0.6);
  expect(Math.abs(sun.y + sun.height / 2 - (sw.y + sw.height / 2))).toBeLessThan(0.6);
  expect(sw.width).toBeLessThanOrEqual(34);
  // Footer: columns of links, and Light / Dark buttons that switch the whole page.
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("navigation", { name: "Product" }).getByRole("link", { name: "Add to Home Screen or Dock" })).toBeVisible();
  await footer.getByRole("button", { name: "Dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
  await footer.getByRole("button", { name: "Light mode" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");
  // On a phone the links fold into a menu.
  await page.setViewportSize({ width: 390, height: 800 });
  const menu = page.getByRole("navigation", { name: "Sections" });
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(menu).toBeVisible();
  await menu.getByRole("link", { name: "FAQ" }).click();
  await expect(menu).toBeHidden();
  for (const [base, file] of [["http://localhost:5179", "favicon-r.ico"], ["http://localhost:5179", "favicon-r.svg"], ["http://localhost:5179", "favicon.ico"], ["http://localhost:5179", "wordmark.svg"], ["http://localhost:5175", "favicon-r.svg"], ["http://localhost:5175", "favicon.ico"]]) {
    expect((await page.request.get(`${base}/${file}`)).ok()).toBe(true);
  }
});

test("the reader itself can be installed as an app", async ({ page }) => {
  const manifest = await (await page.request.get("http://localhost:5175/app/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "Readie", display: "standalone", start_url: "/app/" });
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
});

test("a new user gets the intro video and a guided tour with a sample paper; both can be replayed from the ⋯ menu", async ({ page }) => {
  const card = page.getByRole("dialog", { name: /^Tour:/ });
  await expect(card).toHaveAccessibleName("Tour: Welcome to Readie");
  // The intro video plays on the first open (muted, from the reader's own files).
  const video = card.locator("video");
  await expect(video).toHaveAttribute("src", "/intro/intro.mp4");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
  expect(await video.evaluate((v: HTMLVideoElement) => v.muted && v.duration > 30)).toBe(true);
  await card.getByRole("button", { name: "Take the tour with a sample paper" }).click();
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();
  await expect(page).toHaveTitle(/Damped pendulum/);
  await expect(card).toHaveAccessibleName("Tour: Markup tools");
  await expect(page.locator(".rd-tour-spot")).toBeVisible();
  // The spotlight sits on the tool buttons.
  const spot = (await page.locator(".rd-tour-spot").boundingBox())!;
  const tools = (await page.locator(".rd-segmented--tools").boundingBox())!;
  expect(Math.abs(spot.x + spot.width / 2 - (tools.x + tools.width / 2))).toBeLessThan(4);
  for (let i = 0; i < 7; i++) await card.getByRole("button", { name: "Next" }).click();
  await expect(card).toHaveAccessibleName("Tour: More");
  await card.getByRole("button", { name: "Done" }).click();
  await expect(card).toHaveCount(0);

  // It does not come back by itself, but the ⋯ menu replays it.
  await page.reload();
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();
  await expect(card).toHaveCount(0);
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Intro and tour" }).click();
  await expect(card).toHaveAccessibleName("Tour: Welcome to Readie");
  await expect(card.locator("video")).toBeVisible();
  await card.getByRole("button", { name: "Take the tour" }).click();
  await expect(card).toHaveAccessibleName("Tour: Markup tools");
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
});

test("first-time users see how to take good notes, and can drop a ready-made format into their notes", async ({ page }) => {
  await openSample(page);
  const guide = notesPanel(page).getByRole("region", { name: "How to take good notes" });
  await expect(guide).toBeVisible();
  await expect(guide).toContainText("Use your own words");
  await expect(guide).toContainText("Questions are notes too");
  await guide.getByRole("button", { name: "Use this format" }).click();
  await expect(guide).toHaveCount(0);
  await expect(notesPage(page)).toBeFocused();
  await expect(notesPage(page).locator("h3").first()).toHaveText("Source and topic");
  await expect(notesPage(page).locator("h3").nth(1)).toHaveText("Main claim (one sentence, in my own words)");
  await expect.poll(() => savedNotes(page)).toContain("Questions I still have");

  // It does not come back by itself, but the ? button opens it again.
  await page.reload();
  await expect(notesPanel(page).getByRole("region", { name: "How to take good notes" })).toHaveCount(0);
  await notesPanel(page).getByRole("button", { name: "How to take good notes" }).click();
  await expect(notesPanel(page).getByRole("region", { name: "How to take good notes" })).toBeVisible();
  await notesPanel(page).getByRole("button", { name: "Back to my notes" }).click();
  await expect(notesPage(page)).toBeVisible();
});

test("converted documents keep their formatting: headings, bold, links, lists, tables, code and pictures", async ({ page }) => {
  await page.locator("input[type=file]").first().setInputFiles(FIXTURE("rich.html"));
  const layer = page.locator(".rd-textlayer");
  await expect(layer.first()).toContainText("A wave carries energy");
  // Greek letters come through (Symbol font), the table is a table, and pages are numbered.
  await expect(page.locator('[data-page="1"] .rd-textlayer')).toContainText("λ");
  await expect(page.locator('[data-page="1"] .rd-textlayer')).toContainText("Speed (m/s)");
  await expect(page.locator('[data-page="1"] .rd-textlayer')).toContainText("1 / 2");
  // The title is shown once, not twice.
  expect(await page.locator('[data-page="1"] .rd-textlayer span', { hasText: "Wave Mechanics: A Short Guide" }).count()).toBe(1);
  // Selection stays exact on the typeset text.
  await selectPhrase(page, "carries");
  expect(await page.evaluate(() => getSelection()?.toString())).toBe("carries");
});

test("each document in the folder list can be downloaded or deleted, and the list can be searched", async ({ page }) => {
  await openSample(page);
  await page.locator("input[type=file]").first().setInputFiles(FIXTURE("outline.md"));
  await expect(page.locator(".rd-textlayer").first()).toContainText("Wave Mechanics");
  await page.getByRole("button", { name: "Documents" }).click();
  const list = page.getByRole("menu", { name: "Documents" });
  await expect(list.getByRole("menuitemradio")).toHaveCount(2);

  // Search: the round icon expands into a box that filters the list.
  await list.getByRole("button", { name: "Search documents" }).click();
  await list.getByRole("searchbox", { name: "Search documents" }).fill("outl");
  await expect(list.getByRole("menuitemradio")).toHaveCount(1);
  await list.getByRole("button", { name: "Close search" }).click();
  await expect(list.getByRole("menuitemradio")).toHaveCount(2);

  // Download saves that document's PDF.
  const [file] = await Promise.all([page.waitForEvent("download"), list.getByRole("button", { name: "Download sample.pdf" }).click()]);
  expect(file.suggestedFilename()).toBe("sample.pdf");

  // Delete asks once more, then removes it.
  await list.getByRole("button", { name: "Delete sample.pdf" }).click();
  await list.getByRole("button", { name: /Click again to delete sample.pdf/ }).click();
  await expect.poll(async () => (await stored<{ name: string }>(page, "readerFiles")).map((f) => f.name)).toEqual(["outline.md"]);
});

test("one palette: nine hues in light and strong, plus white and black, and every color works with every tool", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: /^Color:/ }).click();
  const palette = page.getByRole("radiogroup", { name: "Markup color" });
  await expect(palette.getByRole("radio")).toHaveCount(20);
  await expect(palette.getByRole("radio", { name: "white" })).toBeVisible();
  await expect(palette.getByRole("radio", { name: "black" })).toBeVisible();
  await expect(palette.getByText("Ink")).toHaveCount(0);
  await palette.getByRole("radio", { name: "strong teal" }).click();
  await selectPhrase(page, "lazy dog");
  await page.getByRole("toolbar", { name: "Selected text" }).getByRole("button", { name: "Underline" }).click();
  await expect.poll(async () => (await stored<{ color: string }>(page, "highlights"))[0]?.color).toBe("teal");
});

test("large documents open at once and fill in; far pages stay light", async ({ page }) => {
  await openSample(page);
  // Pages near the window get their text layer; a page further down gets it when you scroll to it.
  await expect(page.locator('[data-page="1"] .rd-textlayer span').first()).toBeVisible();
  if (await page.getByRole("button", { name: "Show pages" }).isVisible()) await page.getByRole("button", { name: "Show pages" }).click();
  await page.getByRole("button", { name: "Go to page 3" }).click();
  await expect(page.locator('[data-page="3"] .rd-textlayer span').first()).toBeAttached();
  // The page box always counts the whole document.
  await expect(page.locator(".rd-jump-total")).toHaveText("of 3");
});

test("a document that can't be opened gets a card with the allowed formats, next steps and ways forward", async ({ page }) => {
  await page.locator("input[type=file]").first().setInputFiles(FIXTURE("sample.png"));
  const card = page.getByRole("alertdialog", { name: "This couldn’t be opened" });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Word (.docx)");
  await expect(card).toContainText("What you can do");
  await expect(card.getByRole("button", { name: "Open a file" })).toBeVisible();
  await card.getByRole("button", { name: "Try a link" }).click();
  await expect(card.getByLabel("Web link")).toBeVisible();
  // A click outside closes it.
  await page.mouse.click(10, 400);
  await expect(card).toHaveCount(0);
});

test("on a small window, find's up and down arrows step through matches and the box stays open", async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 800 });
  await openSample(page);
  await page.getByRole("button", { name: "Find in document" }).click();
  await page.keyboard.type("conserved");
  const count = page.locator(".rd-find-count");
  await expect(count).toHaveText(/^1 \//);
  await page.getByRole("button", { name: "Next match" }).click();
  await expect(count).toHaveText(/^2 \//);
  await page.getByRole("button", { name: "Previous match" }).click();
  await expect(count).toHaveText(/^1 \//);
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByRole("searchbox", { name: "Find in document" })).toHaveValue("");
});

test("the reader opens in light mode by default", async ({ page }) => {
  await expect(page.locator(".rd-root")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("light");
});

// ---------------------------------------------------------------- toolbar folding and the tour

test("the toolbar folds to a strip, comes back, and stays as you left it after a reload", async ({ page }) => {
  await openSample(page);
  await expect(page.getByRole("button", { name: "Documents" })).toBeVisible();

  await page.getByRole("button", { name: "Hide toolbar" }).click();
  await expect(page.getByRole("button", { name: "Show toolbar" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Documents" })).toBeHidden();

  await page.reload();
  await expect(page.getByRole("button", { name: "Show toolbar" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Documents" })).toBeHidden();

  await page.getByRole("button", { name: "Show toolbar" }).click();
  await expect(page.getByRole("button", { name: "Hide toolbar" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Documents" })).toBeVisible();
});

test("the tour in the web app does not ask where notes are saved", async ({ page }) => {
  await expect(page.getByRole("dialog", { name: "Tour: Welcome to Readie" })).toBeVisible();
  await expect(page.getByText("Where your notes are saved")).toHaveCount(0);
});

// ---------------------------------------------------------------- floating bar and card stay on screen

async function insideWindow(page: Page, locator: ReturnType<Page["locator"]>) {
  const box = await locator.boundingBox();
  const size = page.viewportSize()!;
  expect(box, "the element should be on screen").not.toBeNull();
  expect(box!.x, "left edge").toBeGreaterThanOrEqual(0);
  expect(box!.y, "top edge").toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width, "right edge").toBeLessThanOrEqual(size.width);
  expect(box!.y + box!.height, "bottom edge").toBeLessThanOrEqual(size.height);
}

test("the selection bar and the definition card stay inside a small window, wherever the selection is", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openSample(page);
  await expect(page.getByRole("button", { name: "Notes", exact: true })).toHaveAttribute("aria-pressed", "false");
  for (const phrase of ["Energy is conserved", "quick brown"]) {
    // A phone-sized page is long: bring the phrase into view first, as a person would scroll to it.
    await page.evaluate((text) => {
      for (const span of Array.from(document.querySelectorAll<HTMLElement>(".rd-textlayer span"))) {
        if (span.textContent?.includes(text)) {
          span.scrollIntoView({ block: "center" });
          break;
        }
      }
    }, phrase);
    await page.waitForTimeout(150);
    await selectPhrase(page, phrase);
    const bar = page.getByRole("toolbar", { name: "Selected text" });
    await expect(bar).toBeVisible();
    await insideWindow(page, bar);
    await page.getByRole("button", { name: "Define" }).click();
    const card = page.getByRole("dialog", { name: "Definition" });
    await expect(card).toBeVisible();
    await insideWindow(page, card);
    await page.getByRole("button", { name: "Close" }).last().click();
  }
});

test("the reader toolbar formats and searches notes while keeping PDF marks separate", async ({ page }) => {
  await openSample(page);
  const notes = notesPage(page);
  const toolbar = page.getByRole("banner");
  await expect(toolbar.getByRole("toolbar", { name: "Formatting" })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: /^Notes (text )?formatting$/ }).filter({ visible: true })).toBeVisible();
  await expect(notesPanel(page).getByRole("toolbar", { name: "Formatting" })).toHaveCount(0);
  await expect.poll(async () => {
    const panelTop = (await notesPanel(page).boundingBox())!.y;
    const header = (await page.locator(".rd-workspace-header").boundingBox())!;
    return Math.abs(panelTop - (header.y + header.height));
  }).toBeLessThanOrEqual(1);
  await notes.fill("A passage in the notes.");
  await notes.press("ControlOrMeta+a");
  const markup = toolbar.getByRole("group", { name: "Markup tools" });
  await markup.getByRole("button", { name: "Highlight", exact: true }).click();
  await expect(notes.locator("span[style*='background']")).toHaveText("A passage in the notes.");
  await expect(page.locator(".rd-highlight")).toHaveCount(0);
  await markup.getByRole("button", { name: "Eraser", exact: true }).click();
  await expect(notes.locator("span[style*='background']")).toHaveCount(0);
  await toolbar.getByRole("searchbox", { name: "Find in notes" }).fill("passage");
  await expect(toolbar.getByText("1 / 1")).toBeVisible();
  await toolbar.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect(notes).not.toHaveCSS("font-size", "15px");
  await page.locator(".rd-page").first().click();
  await expect(toolbar.getByRole("searchbox", { name: "Find in document" })).toBeVisible();
});

test("notes edit, indent, paste formatted text and clear highlights", async ({ page }) => {
  await openSample(page);
  const notes = notesPage(page);
  const formatting = page.getByRole("toolbar", { name: "Formatting" });
  await notes.click();
  await page.keyboard.type("First line");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second linex");
  await page.keyboard.press("Backspace");
  await expect(notes).toContainText("Second line");
  await page.keyboard.press("Tab");
  await expect(notes.locator("blockquote, [style*='margin-left']")).toContainText("Second line");
  await page.keyboard.press("Shift+Tab");

  await notes.press("ControlOrMeta+a");
  await notes.evaluate((el) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "Copied text");
    clipboardData.setData("text/html", '<p><strong>Copied</strong> <u>text</u><style>p { display: none }</style></p>');
    // Gecko ignores clipboard payloads passed to the synthetic ClipboardEvent constructor.
    const paste = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(paste, "clipboardData", { value: clipboardData });
    el.dispatchEvent(paste);
  });
  const copied = notes.locator("strong, b");
  await expect(copied).toHaveText("Copied");
  await expect(notes.getByText("text", { exact: true })).toHaveCSS("text-decoration-line", /underline/);
  await expect(notes.locator("style")).toHaveCount(0);
  await expect(notes).not.toContainText("First line");
  await formatting.getByRole("button", { name: "Notes text formatting" }).click();
  await formatting.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(notes).toContainText("First line");
  await formatting.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(copied).toHaveText("Copied");
  await notes.press("ControlOrMeta+a");
  await formatting.getByRole("button", { name: "Notes highlights" }).click();
  await formatting.getByRole("button", { name: "Highlight in notes: light yellow" }).click();
  await expect(notes.locator("span[style*='background']").first()).toBeVisible();
  await formatting.getByRole("button", { name: "Clear note highlight" }).click();
  await expect(notes.locator("span[style*='background']")).toHaveCount(0);
  await notes.press("ControlOrMeta+z");
  await expect(notes.locator("span[style*='background']").first()).toBeVisible();
  await notes.press("ControlOrMeta+Shift+z");
  await expect(notes.locator("span[style*='background']")).toHaveCount(0);
  await expect.poll(() => savedNotes(page)).toContain("Copied");
  await page.reload();
  await expect(notes).toContainText("Copied text");
  await expect(notes.getByText("text", { exact: true })).toHaveCSS("text-decoration-line", /underline/);
});

test("notes can be highlighted, and the highlight is kept after a reload", async ({ page }) => {
  await openSample(page);
  const notes = page.getByRole("textbox", { name: "Your notes" });
  await notes.click();
  await page.keyboard.type("Key idea: friction matters a lot.");
  await expect.poll(() => savedNotes(page)).toContain("friction matters");
  // Select "friction matters" inside the notes, then highlight it from the notes toolbar.
  await notes.evaluate((el) => {
    const text = el.querySelector("p")!.firstChild as Text;
    const start = text.textContent!.indexOf("friction");
    const range = document.createRange();
    range.setStart(text, start);
    range.setEnd(text, start + "friction matters".length);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.getByRole("button", { name: "Notes highlights" }).click();
  await page.getByRole("toolbar", { name: "Formatting" }).getByRole("button", { name: "Highlight in notes: light yellow" }).click();
  await expect(notes.locator("span[style*='background']")).toHaveText("friction matters");
  await expect.poll(() => savedNotes(page)).toContain("background");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Your notes" }).locator("span[style*='background']")).toHaveText("friction matters");
});

test("a highlight inside an imported PDF becomes a mark: the eraser clears it, and the text stays", async ({ page }) => {
  const SOURCE = path.join(process.cwd(), "tests/fixtures/with-highlight.pdf");
  await page.locator("input[type=file]").first().setInputFiles(SOURCE);
  // The PDF's own highlight is now a Readie mark (not drawn into the page image), so it can be erased.
  await expect(page.locator(".rd-highlight").first()).toBeVisible();
  const imported = await stored<{ quote: string }>(page, "highlights");
  expect(imported).toHaveLength(1);
  expect(imported[0]!.quote).toBe("Energy is conserved in a closed system.");

  // The built-in eraser clears it, like any other mark.
  await page.getByRole("button", { name: "Eraser", exact: true }).click();
  await page.getByRole("button", { name: "Eraser options" }).click();
  await page.getByRole("button", { name: "Clear this page" }).click();
  await page.getByRole("button", { name: "Clear page 1?" }).click();
  await expect(page.locator(".rd-highlight")).toHaveCount(0);
  await expect(page.locator(".rd-textlayer")).toContainText("Friction converts it into heat.");

  // It stays cleared after a reload, and the import does not bring it back.
  await page.reload();
  await expect(page.locator(".rd-textlayer")).toContainText("Energy is conserved");
  await expect(page.locator(".rd-highlight")).toHaveCount(0);
});

test("notes: pick a colour to highlight; press the same colour on highlighted text to remove it", async ({ page }) => {
  await openSample(page);
  const notes = page.getByRole("textbox", { name: "Your notes" });
  const toolbar = page.getByRole("toolbar", { name: "Formatting" });
  await notes.click();
  await page.keyboard.type("Key idea: friction matters a lot. Momentum matters too.");
  await expect.poll(() => savedNotes(page)).toContain("Momentum matters");
  const selectText = (word: string) =>
    notes.evaluate((el, w) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node && !(node.textContent ?? "").includes(w)) node = walker.nextNode();
      const start = (node?.textContent ?? "").indexOf(w);
      const range = document.createRange();
      range.setStart(node!, start);
      range.setEnd(node!, start + w.length);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    }, word);
  const pick = async (name: string) => {
    const palette = toolbar.getByRole("button", { name: "Notes highlights" });
    if (await palette.getAttribute("aria-expanded") !== "true") await palette.click();
    await toolbar.getByRole("button", { name, exact: true }).click();
  };

  // Two colours: a light yellow and a solid green.
  await selectText("friction matters");
  await pick("Highlight in notes: light yellow");
  await selectText("Momentum matters");
  await pick("Highlight in notes: solid green");
  await expect(notes.locator("span[style*='background']")).toHaveCount(2);

  // The same colour on the yellow text takes the highlight off.
  await selectText("friction matters");
  await pick("Highlight in notes: light yellow");
  await expect(notes.locator("span[style*='background']")).toHaveCount(1);

  // With only the cursor inside the green highlight, the same colour removes it.
  await notes.evaluate((el) => {
    const span = el.querySelector("span[style*='background']")!;
    const range = document.createRange();
    range.setStart(span.firstChild!, 2);
    range.collapse(true);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await pick("Highlight in notes: solid green");
  await expect(notes.locator("span[style*='background']")).toHaveCount(0);
  await expect.poll(() => savedNotes(page)).toContain("Momentum matters too.");
});

test("notes: the same colour buttons highlight, switch the colour, and remove the highlight", async ({ page }) => {
  await openSample(page);
  const notes = page.getByRole("textbox", { name: "Your notes" });
  const toolbar = page.getByRole("toolbar", { name: "Formatting" });
  await notes.click();
  await page.keyboard.type("Key idea: friction matters a lot.");
  await notes.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const node = walker.nextNode()!;
    const start = (node.textContent ?? "").indexOf("friction matters");
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, start + "friction matters".length);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  const pick = async (name: string) => {
    const palette = toolbar.getByRole("button", { name: "Notes highlights" });
    if (await palette.getAttribute("aria-expanded") !== "true") await palette.click();
    await toolbar.getByRole("button", { name, exact: true }).click();
  };
  const background = () => notes.locator("span[style*='background']").first().evaluate((el) => (el as HTMLElement).style.backgroundColor);

  await pick("Highlight in notes: light yellow");
  await expect(notes.locator("span[style*='background']")).toHaveCount(1);
  // Another colour on the same highlighted text switches it.
  const yellow = await background();
  await pick("Highlight in notes: solid green");
  await expect.poll(background).not.toBe(yellow);
  await expect(notes.locator("span[style*='background']")).toHaveCount(1);
  // The same colour again takes the highlight off.
  await pick("Highlight in notes: solid green");
  await expect(notes.locator("span[style*='background']")).toHaveCount(0);
});

test("on a phone the toolbar is one row, and single and two-page reading are in the ⋯ menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await openSample(page);
  const toolbar = page.locator(".rd-toolbar");
  const widths = await toolbar.evaluate((bar) => {
    const right = bar.getBoundingClientRect().right;
    const overflowing = [...bar.querySelectorAll<HTMLElement>("*")]
      .filter((el) => el.getBoundingClientRect().right > right + 1)
      .map((el) => el.getAttribute("aria-label") ?? el.className.toString());
    return { toolbar: bar.scrollWidth, viewport: window.innerWidth, overflowing };
  });
  expect(widths.toolbar, `toolbar overflow: ${widths.overflowing.join(", ")}`).toBeLessThanOrEqual(widths.viewport + 1);
  // One row: every visible control in the bar starts on the same line.
  const tops = await page.evaluate(() => {
    const bar = document.querySelector<HTMLElement>(".rd-toolbar")!;
    const first = bar.getBoundingClientRect().top;
    return [...bar.querySelectorAll<HTMLElement>("button, input, form")]
      .filter((e) => e.getBoundingClientRect().width > 0 && !["absolute", "fixed"].includes(getComputedStyle(e).position))
      .map((e) => Math.round(e.getBoundingClientRect().top - first));
  });
  expect(Math.max(...tops), "every control is on one row").toBeLessThan(24);
  for (const name of ["More", "Notes"]) {
    await expect(toolbar.getByRole("button", { name, exact: true })).toBeVisible();
  }
  // Two-page and single-page reading, zoom and find live in ⋯ → Reading on a phone.
  await toolbar.getByRole("button", { name: "More", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Find in document" })).toBeVisible();
  await page.getByRole("menuitemradio", { name: "Single page" }).waitFor();
  await page.getByRole("menuitemradio", { name: "Two pages" }).click();
  await toolbar.getByRole("button", { name: "More", exact: true }).click();
  await expect(page.getByRole("menuitemradio", { name: "Two pages" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("menuitemradio", { name: "Single page" }).click();
  await toolbar.getByRole("button", { name: "More", exact: true }).click();
  await expect(page.getByRole("menuitemradio", { name: "Single page" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
});

test("captures research connections, links library resources and exports a Markdown report", async ({ page }) => {
  await openSample(page);
  for (const phrase of ["quick brown", "lazy dog"]) {
    await selectPhrase(page, phrase);
    await page.getByRole("button", { name: "Connect", exact: true }).click();
    const inspector = page.getByRole("dialog", { name: "sample" });
    await inspector.getByRole("button", { name: "Save selected text" }).click();
    await expect(inspector.getByRole("button", { name: "Save selected text" })).toHaveCount(0);
    if (phrase === "quick brown") await page.keyboard.press("Escape");
  }
  const inspector = page.getByRole("dialog", { name: "sample" });
  await inspector.getByRole("combobox", { name: "From", exact: true }).selectOption({ index: 1 });
  await inspector.getByRole("combobox", { name: "To", exact: true }).selectOption({ index: 2 });
  await inspector.getByRole("combobox", { name: "Relationship", exact: true }).selectOption("Supports");
  await inspector.getByRole("combobox", { name: "Color", exact: true }).selectOption("teal");
  await inspector.getByLabel("Emoji or short label").fill("💡");
  await inspector.getByLabel("Dashed connector").check();
  await inspector.getByRole("button", { name: "Save connection" }).click();
  await expect(inspector.getByText("Connected two passages · Supports.")).toBeVisible();
  await inspector.getByRole("combobox", { name: "Status", exact: true }).selectOption("Reviewed");
  await inspector.getByLabel("Tags").fill("Methods, Evidence");
  await inspector.getByRole("button", { name: "Save properties" }).click();
  await expect(inspector.getByText(/Status changed to Reviewed/)).toBeVisible();
  await inspector.getByLabel("Reading log").fill("The second passage supports the first.");
  await inspector.getByRole("button", { name: "Add to reading log" }).click();
  await expect(inspector.getByText("The second passage supports the first.", { exact: true })).toBeVisible();
  await inspector.getByRole("button", { name: "Connection map" }).click();
  await expect(inspector.getByText("💡 Supports")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".rd-passage-mark--dashed")).toHaveCount(2);

  const notesButton = page.getByRole("button", { name: "Notes", exact: true });
  if ((await notesButton.getAttribute("aria-pressed")) !== "true") await notesButton.click();
  await notesPanel(page).getByLabel("Reading templates").click();
  await page.getByRole("button", { name: "Argument map", exact: true }).click();
  await expect(notesPage(page)).toContainText("Counterarguments");

  await page.getByRole("button", { name: "Download", exact: true }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /Notes as Markdown/ }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("sample - notes.md");
  const report = fs.readFileSync((await download.path())!, "utf8");
  expect(report).toContain("Counterarguments");
  expect(report).toContain("💡 Supports · teal, dashed");
  expect(report).toContain("Status: Reviewed");

  await page.locator("input[type=file]").first().setInputFiles({ name: "Resource.pdf", mimeType: "application/pdf", buffer: fs.readFileSync(SAMPLE) });
  await expect.poll(async () => (await stored(page, "readerFiles")).length).toBe(2);
  await page.getByRole("navigation", { name: "Workspace views" }).getByRole("button", { name: "Library" }).click();
  await page.getByRole("button", { name: "Inspect sample" }).click();
  await inspector.getByRole("combobox", { name: "Library document", exact: true }).selectOption({ label: "Resource" });
  await inspector.getByRole("button", { name: "Link document" }).click();
  await inspector.getByRole("button", { name: "Resource", exact: true }).click();
  const resource = page.getByRole("dialog", { name: "Resource" });
  await resource.getByRole("button", { name: "Connection map" }).click();
  await expect(resource.getByRole("heading", { name: "Backlinks" })).toBeVisible();
  await resource.getByRole("button", { name: "sample" }).click();
  await inspector.getByRole("combobox", { name: "Status", exact: true }).selectOption("Archived");
  await inspector.getByRole("button", { name: "Save properties" }).click();
  await expect(inspector.getByText("Status changed to Archived.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Inspect sample" })).toHaveCount(0);
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(page.getByRole("button", { name: "Inspect sample" })).toBeVisible();
  await page.reload();
  await page.getByRole("navigation", { name: "Workspace views" }).getByRole("button", { name: "Library" }).click();
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search library" }).fill("evidence");
  await page.getByRole("button", { name: "Inspect sample" }).click();
  await expect(inspector.getByRole("combobox", { name: "Status" })).toHaveValue("Archived");
  await expect(inspector.getByText("The second passage supports the first.", { exact: true })).toBeVisible();
});

test("keeps the library, paper, and notebook side by side and switches between reading views", async ({ page }) => {
  await openSample(page);
  const library = page.getByRole("complementary", { name: "Reading workspace" });
  const notebook = page.getByRole("region", { name: "Notes" });
  const paper = page.locator(".rd-pages");
  const find = page.getByRole("searchbox", { name: "Find in document" });
  const firstPage = page.locator('.rd-page[data-page="1"]');

  await expect(page.getByRole("main", { name: "sample", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "sample", exact: true })).toHaveCount(0);
  await expect(library.getByRole("button", { name: "Read sample" })).toHaveAttribute("aria-current", "true");
  await expect(notebook).toBeVisible();
  const [railBounds, paperBounds, noteBounds] = await Promise.all([library.boundingBox(), paper.boundingBox(), notebook.boundingBox()]);
  expect(railBounds!.x + railBounds!.width).toBeLessThanOrEqual(paperBounds!.x + 1);
  expect(paperBounds!.x + paperBounds!.width).toBeLessThanOrEqual(noteBounds!.x + 1);

  await find.fill("quick brown");
  await expect(firstPage.locator("[data-current-match]")).toBeVisible();
  await page.getByRole("button", { name: "Plain text" }).click();
  await expect(page.locator('.rd-transcript-page[data-page="1"] mark[data-current-match]')).toHaveText("quick brown");
  await expect(firstPage).toHaveCount(0);
  await page.getByRole("button", { name: "Paper", exact: true }).click();
  await expect(firstPage.locator("[data-current-match]")).toBeVisible();
  await find.fill("");

  await selectPhrase(page, "quick brown");
  await page.getByRole("button", { name: "Highlight yellow" }).click();
  await notebook.getByRole("button", { name: "Annotations", exact: true }).click();
  await expect(notebook.getByRole("button", { name: /Page 1.*Highlight.*quick brown/ })).toBeVisible();
  await expect(notesPage(page)).toBeHidden();
  await notebook.getByRole("button", { name: "Research", exact: true }).click();
  await notebook.getByRole("button", { name: "Open inspector" }).click();
  await expect(page.getByRole("dialog", { name: "sample" })).toBeVisible();
  await page.keyboard.press("Escape");
  await notebook.getByRole("button", { name: "Notebook notes" }).click();
  await expect(notesPage(page)).toBeVisible();
  await library.getByRole("button", { name: "Collapse library sidebar" }).click();
  await expect(library.getByRole("button", { name: "Expand library sidebar" })).toBeVisible();
});

test("desktop reference workspace saves research beside PDF, plain text, and expanded notes", async ({ page }) => {
  await page.setViewportSize({ width: 1824, height: 1368 });
  await openSample(page);
  const research = page.getByRole("complementary", { name: "Document research" });
  await expect(research).toBeVisible();
  await expect(notesPanel(page)).toBeVisible();
  await expect(page.locator(".rd-reader-footer")).toHaveCount(0);
  await research.getByRole("textbox", { name: "Write a research entry" }).fill("Compare the measurements on page two.");
  await research.getByRole("button", { name: "Save research entry" }).click();
  await expect(research.getByText("Compare the measurements on page two.")).toBeVisible();
  await page.getByRole("button", { name: "Plain text", exact: true }).click();
  await expect(page.locator(".rd-transcript-text").first()).toBeVisible();
  await page.getByRole("button", { name: "Paper", exact: true }).click();
  await expect(notesPanel(page)).toBeVisible();
  await expect(notesPanel(page).locator(".rd-notes-foot")).toHaveCount(0);
  const notebook = (await notesPanel(page).boundingBox())!;
  const panel = (await research.boundingBox())!;
  expect(notebook.x + notebook.width).toBeLessThanOrEqual(panel.x + 1);
  await page.getByRole("searchbox", { name: "Search workspace" }).fill("sample");
  await expect(page.getByRole("button", { name: "sample", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await research.getByRole("button", { name: "Hide document research" }).click();
  await expect(research).toHaveCount(0);
  await page.getByRole("button", { name: "Show document research" }).click();
  await expect(research.getByText("Compare the measurements on page two.")).toBeVisible();
});

test("Figma workspace Home, Library, and themes use the local library", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 1024 });
  const navigation = page.getByRole("navigation", { name: "Workspace views" });
  await expect(page.getByRole("heading", { name: /Welcome to Readie/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open file", exact: true })).toBeVisible();
  await openSample(page);
  await page.getByRole("button", { name: "Inspector", exact: true }).click();
  const inspector = page.getByRole("dialog", { name: "sample" });
  await inspector.getByLabel("Tags").fill("Methods");
  await inspector.getByRole("button", { name: "Save properties" }).click();
  await expect(inspector.getByText(/Tags updated/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Methods", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Methods", exact: true })).toBeVisible();
  const overview = page.getByRole("complementary", { name: "Theme overview" });
  await expect(overview.getByRole("button", { name: "sample", exact: true })).toBeVisible();
  await overview.getByRole("button", { name: "Hide theme overview" }).click();
  await expect(overview).toHaveCount(0);
  await page.getByRole("group", { name: "Theme views" }).getByRole("button", { name: "Sources" }).click();
  await page.getByRole("region", { name: "Sources" }).getByRole("button", { name: "sample", exact: true }).click();
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();
  await navigation.getByRole("button", { name: "Home" }).click();
  await page.getByRole("searchbox", { name: "Search your sources" }).fill("sample");
  await page.getByRole("button", { name: "sample", exact: true }).click();
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();
});

test("shows the reader’s name and opens the account card without moving the workspace", async ({ page }) => {
  await page.route("**/api/account", (route) => route.fulfill({
    json: { enabled: true, user: { name: "Alex Rivera" } },
  }));
  await page.reload();
  const account = page.getByLabel("Alex Rivera account");
  await expect(account).toContainText("AR");
  const navigation = page.getByRole("navigation", { name: "Workspace views" });
  const bounds = await navigation.boundingBox();
  await account.click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  expect(await navigation.boundingBox()).toEqual(bounds);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeHidden();
  await expect(account).toBeFocused();
});
