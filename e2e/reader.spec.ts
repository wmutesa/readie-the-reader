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

async function storedHighlights(page: Page) {
  return page.evaluate(
    () =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open("wrider-reader");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains("highlights")) return resolve([]);
          const all = db.transaction("highlights").objectStore("highlights").getAll();
          all.onsuccess = () => resolve(all.result);
          all.onerror = () => reject(all.error);
        };
      }),
  ) as Promise<{ quote: string; page: number; color: string; start: number; end: number }[]>;
}

test.beforeEach(async ({ page }) => {
  await page.goto("http://localhost:5175/");
  await page.evaluate(() => indexedDB.databases().then((dbs) => dbs.forEach((d) => d.name && indexedDB.deleteDatabase(d.name))));
  await page.reload();
});

test("dragging across words selects exactly those words and highlights them", async ({ page }) => {
  await page.locator("input[type=file]").setInputFiles(SAMPLE);
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();

  const phrase = await phraseRect(page, "quick brown");
  expect(phrase).not.toBeNull();
  const y = (phrase!.top + phrase!.bottom) / 2;
  await page.mouse.move(phrase!.left + 1, y);
  await page.mouse.down();
  await page.mouse.move(phrase!.right - 1, y, { steps: 6 });
  await page.mouse.up();

  await expect(page.getByRole("toolbar", { name: "Selected text" })).toBeVisible();
  await page.getByRole("button", { name: "Highlight yellow" }).click();

  await expect(page.locator(".rd-highlight").first()).toBeVisible();
  const saved = await storedHighlights(page);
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

test("a selection across two pages gives one highlight per page", async ({ page }) => {
  // Tall enough that both pages are on screen, so the drag can reach the second one.
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.locator("input[type=file]").setInputFiles(SAMPLE);
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();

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

  const saved = await storedHighlights(page);
  expect(saved.map((h) => h.page).sort()).toEqual([1, 2]);
  expect(saved.every((h) => h.color === "blue")).toBe(true);
  expect(saved.find((h) => h.page === 1)?.quote.startsWith("Momentum")).toBe(true);
});

test("sidebar lists highlights, shows them on the page, and removes them", async ({ page }) => {
  await page.locator("input[type=file]").setInputFiles(SAMPLE);
  await expect(page.locator(".rd-textlayer span").first()).toBeVisible();

  const phrase = await phraseRect(page, "lazy dog");
  const y = (phrase!.top + phrase!.bottom) / 2;
  await page.mouse.move(phrase!.left + 1, y);
  await page.mouse.down();
  await page.mouse.move(phrase!.right - 1, y, { steps: 6 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Highlight green" }).click();

  const list = page.getByRole("list").filter({ has: page.locator(".rd-item") });
  await expect(list.locator(".rd-item-quote")).toHaveText("“lazy dog”");
  await expect(page.locator(".rd-jump")).toContainText("of 2");

  await list.getByRole("button", { name: "Remove" }).click();
  await expect(page.locator(".rd-item")).toHaveCount(0);
  expect(await storedHighlights(page)).toHaveLength(0);

  // Page jump moves the view to page 2.
  await page.getByLabel("Page").fill("2");
  await page.getByLabel("Page").press("Enter");
  await expect(page.locator('[data-page="2"]')).toBeInViewport();

  // Hiding the sidebar gives the pages the space back.
  await page.getByRole("button", { name: "Hide sidebar" }).click();
  await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
});
