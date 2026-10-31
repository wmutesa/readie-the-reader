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

/** Selects a phrase, opens the writing card, writes `text` and saves it as a note or a comment. */
async function writeNote(page: Page, phrase: string, text: string, kind: "Note" | "Comment") {
  await selectPhrase(page, phrase);
  await page.getByRole("button", { name: "Note", exact: true }).click();
  await page.getByLabel("Your note").fill(text);
  await page.getByRole("group", { name: "Save as" }).getByRole("button", { name: kind }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto("http://localhost:5175/");
  await page.evaluate(() => indexedDB.databases().then((dbs) => dbs.forEach((d) => d.name && indexedDB.deleteDatabase(d.name))));
  await page.reload();
});

test("dragging across words selects exactly those words and highlights them", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "quick brown");
  await page.getByRole("button", { name: "Highlight yellow" }).click();

  await expect(page.locator(".rd-highlight").first()).toBeVisible();
  const saved = await stored<{ quote: string; page: number; color: string }>(page, "highlights");
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ quote: "quick brown", page: 1, color: "yellow" });

  // Highlights come back after a reload, painted over the same words.
  await page.reload();
  await expect(page.locator(".rd-highlight").first()).toBeVisible();
  const again = await phraseRect(page, "quick brown");
  const box = await page.locator(".rd-highlight").first().boundingBox();
  expect(box!.x).toBeCloseTo(again!.left, 0);
  expect(box!.width).toBeCloseTo(again!.right - again!.left, 0);
});

// Helvetica 14pt starting at x = 72pt. Where each phrase is printed follows from Helvetica's published
// letter widths (Adobe AFM): the sample PDF has no kerning or spacing tricks. Positions are in points.
//   "quick brown":   72 + 2001 × 14/1000  →  72 + 7336 × 14/1000
//   "friction acts": 72 + 15506 × 14/1000 →  72 + 20563 × 14/1000
const PRINTED = [
  { phrase: "quick brown", from: 72 + (2001 * 14) / 1000, to: 72 + (7336 * 14) / 1000 },
  { phrase: "friction acts", from: 72 + (15506 * 14) / 1000, to: 72 + (20563 * 14) / 1000 },
];

for (const { phrase, from, to } of PRINTED) {
  test(`the selection and highlight sit exactly on the printed words: "${phrase}"`, async ({ page }) => {
    await openSample(page);
    // The page is 612pt wide, so its width on screen gives the zoom.
    const pageBox = async () => (await page.locator('[data-page="1"]').boundingBox())!;
    const expected = async () => {
      const box = await pageBox();
      const scale = box.width / 612;
      return { left: box.x + from * scale, right: box.x + to * scale };
    };

    // The text layer is measured again when the fonts arrive, so wait for it to settle.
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
    const saved = await stored<{ quote: string }>(page, "highlights");
    expect(saved[0]?.quote).toBe(phrase);
  });
}

// Courier 12pt: every letter is exactly 0.6 em (7.2pt) wide. "code = x + y * z;" starts at x = 72pt on page 2,
// so "x + y" (letters 7 to 11) is printed from 72 + 7 × 7.2 to 72 + 12 × 7.2 pt.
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
  const saved = await stored<{ quote: string; page: number }>(page, "highlights");
  expect(saved[0]).toMatchObject({ quote: "x + y", page: 2 });
});

test("Fit width keeps the page and its comment cards inside the window", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSample(page);
  const area = page.locator(".rd-pages");
  const hasSideScroll = () => area.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(await hasSideScroll()).toBe(false);

  await writeNote(page, "isolated system", "Does the card fit?", "Comment");
  const card = page.getByRole("article", { name: "Comment" });
  await expect(card).toBeVisible();
  const cardBox = (await card.boundingBox())!;
  const areaBox = (await area.boundingBox())!;
  expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(areaBox.x + areaBox.width + 1);
  expect(await hasSideScroll()).toBe(false);

  // Zooming leaves Fit mode; Fit width returns to it.
  const fit = page.getByRole("button", { name: "Fit width" });
  await expect(fit).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(fit).toHaveAttribute("aria-pressed", "false");
  await fit.click();
  await expect(fit).toHaveAttribute("aria-pressed", "true");
});

test("a selection across two pages gives one highlight per page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await openSample(page);

  const from = await phraseRect(page, "Momentum");
  const to = await phraseRect(page, "Second page");
  await page.mouse.move(from!.left + 1, (from!.top + from!.bottom) / 2);
  await page.mouse.down();
  await page.mouse.move(to!.right - 1, (to!.top + to!.bottom) / 2, { steps: 12 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Highlight blue" }).click();
  // Wait until both pages have painted the new highlight, so every save has finished.
  await expect(page.locator('[data-page="1"] .rd-highlight').first()).toBeVisible();
  await expect(page.locator('[data-page="2"] .rd-highlight').first()).toBeVisible();

  const saved = await stored<{ page: number; color: string; quote: string }>(page, "highlights");
  expect(saved.map((h) => h.page).sort()).toEqual([1, 2]);
  expect(saved.every((h) => h.color === "blue")).toBe(true);
  expect(saved.find((h) => h.page === 1)?.quote.startsWith("Momentum")).toBe(true);
});

test("the Highlights tab lists, shows and removes highlights; the page jump works", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "lazy dog");
  await page.getByRole("button", { name: "Highlight green" }).click();

  await page.getByRole("tab", { name: "Highlights" }).click();
  await expect(page.locator(".rd-item-quote")).toHaveText("“lazy dog”");
  await expect(page.locator(".rd-jump")).toContainText("of 2");

  await page.getByRole("tabpanel").getByRole("button", { name: "Remove" }).click();
  await expect(page.locator(".rd-item")).toHaveCount(0);
  expect(await stored(page, "highlights")).toHaveLength(0);

  await page.getByLabel("Page", { exact: true }).fill("2");
  await page.getByLabel("Page", { exact: true }).press("Enter");
  await expect(page.locator('[data-page="2"]')).toBeInViewport();

  await page.getByRole("button", { name: "Hide sidebar" }).click();
  await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
});

test("a note goes to the Notes list with its page and line, and survives a reload", async ({ page }) => {
  await openSample(page);
  await writeNote(page, "friction acts", "Check the friction model", "Note");

  await expect(page.getByRole("tab", { name: "Notes" })).toHaveAttribute("aria-selected", "true");
  const item = page.locator(".rd-item").first();
  await expect(item).toContainText("p.1 · l.3");
  await expect(item).toContainText("“friction acts”");
  await expect(item).toContainText("Check the friction model");
  await expect(page.locator(".rd-mark--note").first()).toBeVisible();

  await page.reload();
  await expect(page.locator(".rd-item").first()).toContainText("Check the friction model");

  // Edit, then delete.
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Edit note").fill("Friction model: revisit");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".rd-item")).toContainText("Friction model: revisit");
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.locator(".rd-item")).toHaveCount(0);
  expect(await stored(page, "readerNotes")).toHaveLength(0);
});

test("the + button writes a note about the whole page", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "Write a note on this page" }).click();
  await page.getByLabel(/Write a note on page/).fill("Good overview page");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".rd-item").first()).toContainText("p.1");
  await expect(page.locator(".rd-item").first()).toContainText("Good overview page");
  // A page note has no line.
  await expect(page.locator(".rd-item-meta").first()).toHaveText("p.1");
});

test("a comment stays in the margin, takes replies, resolves, and survives a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1700, height: 1000 });
  await openSample(page);
  await writeNote(page, "isolated system", "Is this always true?", "Comment");

  const card = page.getByRole("article", { name: "Comment" });
  await expect(card).toBeVisible();
  await expect(card).toContainText("You");
  await expect(card).toContainText("Is this always true?");
  await expect(page.locator(".rd-mark--comment").first()).toBeVisible();
  await expect(page.locator(".rd-connector").first()).toBeAttached();

  await card.getByRole("button", { name: "Reply" }).click();
  await card.getByLabel("Write a reply").fill("Only when nothing crosses the boundary.");
  await card.getByRole("button", { name: "Send" }).click();
  await expect(card).toContainText("Only when nothing crosses the boundary.");

  await page.reload();
  await expect(page.getByRole("article", { name: "Comment" })).toContainText("Only when nothing crosses the boundary.");

  await page.getByRole("button", { name: "Resolve comment" }).click();
  await expect(page.getByText("✓ Resolved")).toBeVisible();
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(page.getByRole("article", { name: "Comment" })).toBeVisible();

  const saved = await stored<{ kind: string; resolved: boolean; replies: unknown[] }>(page, "readerNotes");
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ kind: "comment", resolved: false });
  expect(saved[0]!.replies).toHaveLength(1);

  await page.getByRole("button", { name: "Delete comment" }).click();
  await expect(page.getByRole("article", { name: "Comment" })).toHaveCount(0);
});

test("Define shows a card that never leaves the device", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "friction");
  await page.getByRole("button", { name: "Define" }).click();
  const card = page.getByRole("dialog", { name: "Definition" });
  await expect(card).toContainText("friction");
  await expect(card).toContainText("never sends your text");
  await card.getByRole("button", { name: "Close" }).click();
  await expect(card).toHaveCount(0);
});

test("find marks every match, counts them and steps through them", async ({ page }) => {
  await openSample(page);
  const find = page.getByRole("searchbox", { name: "Find in document" });
  await find.fill("conserved");
  await expect(page.locator(".rd-find-count")).toHaveText("1 / 2");
  await expect(page.locator(".rd-match")).toHaveCount(2);
  await expect(page.locator("[data-current-match]").first()).toBeVisible();

  await find.press("Enter");
  await expect(page.locator(".rd-find-count")).toHaveText("2 / 2");
  await page.getByRole("button", { name: "Previous match" }).click();
  await expect(page.locator(".rd-find-count")).toHaveText("1 / 2");

  // A phrase that runs onto the next page still finds, and case does not matter.
  await find.fill("WORK");
  await expect(page.locator(".rd-find-count")).toHaveText("1 / 2");
  await expect(page.locator('[data-page="2"] .rd-match')).toHaveCount(2);

  await find.fill("zzzz");
  await expect(page.locator(".rd-find-count")).toHaveText("No results");
  await find.press("Escape");
  await expect(page.locator(".rd-match")).toHaveCount(0);
});

test("thumbnails jump to a page and show a dot where there are notes", async ({ page }) => {
  await openSample(page);
  await expect(page.getByRole("button", { name: /^Go to page \d/ })).toHaveCount(2);
  await page.getByRole("button", { name: "Go to page 2" }).click();
  await expect(page.locator('[data-page="2"]')).toBeInViewport();
  await expect(page.getByRole("button", { name: "Go to page 2" })).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: "Go to page 1" }).click();
  await page.getByRole("button", { name: "Write a note on this page" }).click();
  await page.getByLabel(/Write a note on page/).fill("marker");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Go to page 1, has notes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Go to page 2" })).toBeVisible();
});

test("Add summary saves your own words per scope, and they come back", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "Add summary" }).click();
  const dialog = page.getByRole("dialog", { name: "Summary" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Check my understanding" })).toBeDisabled();

  await dialog.getByRole("textbox", { name: /Your summary/ }).fill("Energy stays constant; friction removes momentum.");
  await expect(dialog.getByText("6 words")).toBeVisible();
  await dialog.getByRole("button", { name: "Save draft" }).click();
  await expect(dialog.getByText("Saved")).toBeVisible();

  // Another scope has its own text.
  await dialog.getByRole("button", { name: "Whole document" }).click();
  await expect(dialog.getByRole("textbox", { name: /Your summary/ })).toHaveValue("");
  await dialog.getByRole("button", { name: /^Page 1$/ }).click();
  await expect(dialog.getByRole("textbox", { name: /Your summary/ })).toHaveValue("Energy stays constant; friction removes momentum.");

  // Clicking outside (in the margin) closes the overlay.
  await page.mouse.click(20, 20);
  await expect(dialog).toHaveCount(0);

  await page.reload();
  await page.getByRole("button", { name: "Add summary" }).click();
  await expect(page.getByRole("textbox", { name: /Your summary/ })).toHaveValue("Energy stays constant; friction removes momentum.");
  const summaries = await stored<{ scope: string; text: string }>(page, "summaries");
  expect(summaries).toHaveLength(1);
  expect(summaries[0]).toMatchObject({ scope: "page" });
});

test("a summary is saved on its own when the overlay closes", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "Add summary" }).click();
  await page.getByRole("textbox", { name: /Your summary/ }).fill("Typed and closed with Escape.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Summary" })).toHaveCount(0);
  await expect.poll(async () => (await stored<{ text: string }>(page, "summaries"))[0]?.text).toBe("Typed and closed with Escape.");
});

test("notes download as Markdown with notes, comments, highlights and summaries", async ({ page }) => {
  await page.setViewportSize({ width: 1700, height: 1000 });
  await openSample(page);
  await writeNote(page, "friction acts", "Revisit friction", "Note");
  await writeNote(page, "isolated system", "Why isolated?", "Comment");
  await selectPhrase(page, "lazy dog");
  await page.getByRole("button", { name: "Highlight pink" }).click();
  await expect(page.locator(".rd-highlight").first()).toBeVisible();
  await page.getByRole("button", { name: "Add summary" }).click();
  await page.getByRole("textbox", { name: /Your summary/ }).fill("My summary text.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.keyboard.press("Escape");

  await page.getByRole("tab", { name: "Notes" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download notes as Markdown" }).click()]);
  expect(download.suggestedFilename()).toBe("sample-notes.md");
  const markdown = fs.readFileSync((await download.path())!, "utf8");
  expect(markdown).toContain("# Notes: sample");
  expect(markdown).toContain("My summary text.");
  expect(markdown).toMatch(/\*\*p\.1 · l\.3\*\* — “friction acts”/);
  expect(markdown).toContain("Revisit friction");
  expect(markdown).toContain("## Comments");
  expect(markdown).toContain("Why isolated?");
  expect(markdown).toContain("(pink) — “lazy dog”");
});

test("the library switches between PDFs, keeps notes apart, and removes a PDF with its notes", async ({ page }) => {
  await openSample(page);
  await selectPhrase(page, "lazy dog");
  await page.getByRole("button", { name: "Highlight yellow" }).click();
  await expect(page.locator(".rd-highlight").first()).toBeVisible();

  // Import a second PDF (same bytes, another name).
  await page.locator("input[type=file]").setInputFiles({ name: "second.pdf", mimeType: "application/pdf", buffer: fs.readFileSync(SAMPLE) });
  await expect(page.getByRole("combobox", { name: "Open a saved PDF" }).locator("option")).toHaveCount(2);
  await expect(page.getByRole("combobox", { name: "Open a saved PDF" })).toHaveValue(/.+/);
  await expect(page.locator(".rd-highlight")).toHaveCount(0);

  // Switch back to the first one: its highlight is there.
  const select = page.getByRole("combobox", { name: "Open a saved PDF" });
  await select.selectOption({ label: "sample.pdf" });
  await expect(page.locator(".rd-highlight").first()).toBeVisible();

  // Removing asks twice, then deletes the PDF and everything saved with it.
  await page.getByRole("button", { name: "Remove PDF" }).click();
  await page.getByRole("button", { name: /Really remove/ }).click();
  await expect(select.locator("option")).toHaveCount(1);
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
  await expect(page.locator(".rd-jump input")).toHaveValue("2");
  await expect.poll(async () => (await stored<{ lastPage: number }>(page, "readerFiles"))[0]?.lastPage).toBe(2);
  await page.reload();
  await expect(page.locator('[data-page="2"]')).toBeInViewport();
  await expect(page.locator(".rd-jump input")).toHaveValue("2");
});

test("it never talks to the network except its own server", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    const { protocol, hostname } = new URL(request.url());
    const local = hostname === "localhost" || hostname === "127.0.0.1";
    if (!local && protocol !== "data:" && protocol !== "blob:") outside.push(request.url());
  });
  await openSample(page);
  await writeNote(page, "friction acts", "offline check", "Note");
  await page.waitForLoadState("networkidle");
  expect(outside).toEqual([]);
});
