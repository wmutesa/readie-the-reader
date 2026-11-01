import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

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
        const open = indexedDB.open("prime-reader");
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
  await page.locator("input[type=file]").setInputFiles(SAMPLE);
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();
}

async function writeNote(page: Page, phrase: string, text: string) {
  await selectPhrase(page, phrase);
  await page.getByRole("button", { name: "Note", exact: true }).click();
  await page.getByLabel("Your note").fill(text);
  await page.getByRole("button", { name: "Save note" }).click();
}

const notesPanel = (page: Page) => page.getByRole("region", { name: "Notes" });

test.beforeEach(async ({ page }) => {
  await page.goto("http://localhost:5175/");
  await page.evaluate(() => {
    localStorage.clear();
    return indexedDB.databases().then((dbs) => dbs.forEach((d) => d.name && indexedDB.deleteDatabase(d.name)));
  });
  await page.reload();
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
  expect(Math.abs(box.width - (again!.right - again!.left))).toBeLessThan(1);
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
      .toBeLessThan(1);
    await selectPhrase(page, phrase);
    await page.getByRole("button", { name: "Highlight yellow" }).click();
    const box = (await page.locator(".rd-highlight").first().boundingBox())!;
    const e = await expected();
    expect(Math.abs(box.x - e.left)).toBeLessThan(1);
    expect(Math.abs(box.x + box.width - e.right)).toBeLessThan(1);
    expect((await stored<{ quote: string }>(page, "highlights"))[0]?.quote).toBe(phrase);
  });
}

// Courier 12pt: every letter is 7.2pt wide. "code = x + y * z;" starts at x = 72pt on page 2.
test("monospace text is exact too", async ({ page }) => {
  await openSample(page);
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

test("clicking a highlight recolors it, adds a note to it, or removes it", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "lazy dog");
  await page.getByRole("button", { name: "Highlight green" }).click();
  await expect(page.locator(".rd-highlight").first()).toBeVisible();

  const r = (await phraseRect(page, "lazy"))!;
  const click = () => page.mouse.click(r.left + 4, (r.top + r.bottom) / 2);
  await click();
  const bar = page.getByRole("toolbar", { name: "Highlight" });
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: "Make it blue" }).click();
  await expect.poll(async () => (await stored<{ color: string }>(page, "highlights"))[0]?.color).toBe("blue");

  await bar.getByRole("button", { name: "Note" }).click();
  await page.getByLabel("Your note").fill("Classic pangram");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(notesPanel(page)).toContainText("Classic pangram");
  expect((await stored<{ quote: string }>(page, "readerNotes"))[0]?.quote).toBe("lazy dog");

  await click();
  await page.getByRole("toolbar", { name: "Highlight" }).getByRole("button", { name: "Remove" }).click();
  await expect(page.locator(".rd-highlight")).toHaveCount(0);
  expect(await stored(page, "highlights")).toHaveLength(0);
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
  const fit = page.getByRole("button", { name: "Fit width" });
  await expect(fit).toHaveAttribute("aria-pressed", "true");
  const zoomValue = async () => Number((await page.locator(".rd-zoom-value").innerText()).replace("%", ""));
  const start = await zoomValue();

  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(fit).toHaveAttribute("aria-pressed", "false");
  expect(await zoomValue()).toBeGreaterThan(start);

  await page.keyboard.press("Control+0");
  await expect(fit).toHaveAttribute("aria-pressed", "true");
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
  await expect(fit).toHaveAttribute("aria-pressed", "false");
});

// ---------------------------------------------------------------- notes

test("a note goes to the floating Notes panel with its page and line, and survives a reload", async ({ page }) => {
  await openSample(page);
  await writeNote(page, "friction acts", "Check the friction model");

  const panel = notesPanel(page);
  await expect(panel).toContainText("p.1 · l.3");
  await expect(panel).toContainText("“friction acts”");
  await expect(panel).toContainText("Check the friction model");
  await expect(page.locator(".rd-mark").first()).toBeVisible();

  await page.reload();
  await expect(notesPanel(page)).toContainText("Check the friction model");
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Edit note").fill("Friction model: revisit");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(notesPanel(page)).toContainText("Friction model: revisit");
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.locator(".rd-note")).toHaveCount(0);
  expect(await stored(page, "readerNotes")).toHaveLength(0);
});

test("the + button writes a note about the whole page", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "Write a note on this page" }).click();
  await page.getByLabel(/Write a note on page/).fill("Good overview page");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".rd-note").first()).toContainText("Good overview page");
  await expect(page.locator(".rd-note-place").first()).toHaveText("p.1");
});

test("the Notes panel can be dragged anywhere, stays there after a reload, and can be closed and reopened", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSample(page);
  const panel = notesPanel(page);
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

  // The arrow keys move it too (for keyboards).
  await page.getByRole("button", { name: /Move notes panel/ }).press("ArrowRight");
  await expect.poll(async () => (await panel.boundingBox())!.x).toBeGreaterThan(after.x + 15);
  const moved = (await panel.boundingBox())!;

  await page.reload();
  const restored = (await notesPanel(page).boundingBox())!;
  expect(Math.abs(restored.x - moved.x)).toBeLessThan(2);
  expect(Math.abs(restored.y - moved.y)).toBeLessThan(2);

  await page.getByRole("button", { name: "Close notes" }).click();
  await expect(notesPanel(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(notesPanel(page)).toBeVisible();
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

// ---------------------------------------------------------------- find, pages, summary, export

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

test("page thumbnails jump to a page, show a dot where there are notes, and the page box jumps", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "Go to page 2" }).click();
  await expect(page.locator('[data-page="2"]')).toBeInViewport();
  await expect(page.getByRole("button", { name: "Go to page 2" })).toHaveAttribute("aria-current", "page");

  await page.getByLabel("Page", { exact: true }).fill("1");
  await page.getByLabel("Page", { exact: true }).press("Enter");
  await expect(page.locator('[data-page="1"]')).toBeInViewport();
  await page.getByRole("button", { name: "Write a note on this page" }).click();
  await page.getByLabel(/Write a note on page/).fill("marker");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Go to page 1, has notes" })).toBeVisible();

  await page.getByRole("button", { name: "Hide pages" }).click();
  await expect(page.getByRole("navigation", { name: "Page thumbnails" })).toHaveCount(0);
});

test("Add summary saves your own words per scope, and they come back", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "Add summary" }).click();
  const dialog = page.getByRole("dialog", { name: "Summary" });
  await dialog.getByRole("textbox", { name: /Your summary/ }).fill("Energy stays constant; friction removes momentum.");
  await expect(dialog.getByText("6 words")).toBeVisible();
  await dialog.getByRole("button", { name: "Save draft" }).click();
  await expect(dialog.getByText("Saved")).toBeVisible();
  await dialog.getByRole("button", { name: "Whole document" }).click();
  await expect(dialog.getByRole("textbox", { name: /Your summary/ })).toHaveValue("");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByRole("button", { name: "Add summary" }).click();
  await expect(page.getByRole("textbox", { name: /Your summary/ })).toHaveValue("Energy stays constant; friction removes momentum.");
});

test("notes download as Markdown with notes, highlights and summaries", async ({ page }) => {
  await openSample(page);
  await writeNote(page, "friction acts", "Revisit friction");
  await selectPhrase(page, "lazy dog");
  await page.getByRole("button", { name: "Highlight pink" }).click();
  await expect(page.locator(".rd-highlight").first()).toBeVisible();
  await page.getByRole("button", { name: "Add summary" }).click();
  await page.getByRole("textbox", { name: /Your summary/ }).fill("My summary text.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.keyboard.press("Escape");

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download notes as Markdown" }).click()]);
  expect(download.suggestedFilename()).toBe("sample-notes.md");
  const markdown = fs.readFileSync((await download.path())!, "utf8");
  expect(markdown).toContain("My summary text.");
  expect(markdown).toMatch(/\*\*p\.1 · l\.3\*\* — “friction acts”/);
  expect(markdown).toContain("Revisit friction");
  expect(markdown).toContain("(pink) — “lazy dog”");
});

// ---------------------------------------------------------------- library and storage

test("the document menu switches PDFs, keeps notes apart, and removes a PDF with its notes", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "lazy dog");
  await page.getByRole("button", { name: "Highlight yellow" }).click();
  await expect(page.locator(".rd-highlight").first()).toBeVisible();

  await page.locator("input[type=file]").setInputFiles({ name: "second.pdf", mimeType: "application/pdf", buffer: fs.readFileSync(SAMPLE) });
  await expect(page.locator(".rd-title-name")).toHaveText("second.pdf");
  await expect(page.locator(".rd-highlight")).toHaveCount(0);

  await page.getByRole("button", { name: /^Document:/ }).click();
  await page.getByRole("menuitemradio", { name: "sample.pdf" }).click();
  await expect(page.locator(".rd-title-name")).toHaveText("sample.pdf");
  await expect(page.locator(".rd-highlight").first()).toBeVisible();

  await page.getByRole("button", { name: /^Document:/ }).click();
  await page.getByRole("menuitem", { name: "Remove this PDF…" }).click();
  await page.getByRole("menuitem", { name: /Click again to remove/ }).click();
  await expect(page.locator(".rd-title-name")).toHaveText("second.pdf");
  await expect.poll(async () => (await stored(page, "highlights")).length).toBe(0);
  expect((await stored<{ name: string }>(page, "readerFiles")).map((f) => f.name)).toEqual(["second.pdf"]);
});

test("a file that is not a PDF is refused and not saved", async ({ page }) => {
  await page.locator("input[type=file]").setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("this is not a pdf") });
  await expect(page.getByRole("alert")).toContainText("could not be read as a PDF");
  expect(await stored(page, "readerFiles")).toHaveLength(0);
});

test("it reopens on the page where you stopped", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "Go to page 2" }).click();
  await expect(page.getByLabel("Page", { exact: true })).toHaveValue("2");
  await expect.poll(async () => (await stored<{ lastPage: number }>(page, "readerFiles"))[0]?.lastPage).toBe(2);
  await page.reload();
  await expect(page.locator('[data-page="2"]')).toBeInViewport();
  await expect(page.getByLabel("Page", { exact: true })).toHaveValue("2");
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
