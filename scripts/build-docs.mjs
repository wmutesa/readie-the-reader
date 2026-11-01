// Turns docs/*.md into styled PDFs in docs/pdf (npm run docs:pdf).
// Uses Playwright's Chromium to print. If your Chromium is somewhere else, set PW_CHROMIUM=/path/to/chrome.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";
import { marked } from "marked";
import { chromium } from "@playwright/test";

const DOCS = join(import.meta.dirname, "..", "docs");
const OUT = join(DOCS, "pdf");
mkdirSync(OUT, { recursive: true });

const css = `
  @page { size: A4; margin: 18mm 16mm 20mm; }
  body { font: 10.5pt/1.55 -apple-system, "Inter", "Helvetica Neue", Arial, sans-serif; color: #1c1c1e; }
  .cover { border-bottom: 1px solid #ddd; padding-bottom: 10px; margin-bottom: 18px; }
  .cover .kicker { font-size: 8pt; letter-spacing: .14em; text-transform: uppercase; color: #8e8e93; margin: 0 0 6px; }
  .cover h1.title { font: 600 22pt/1.2 Georgia, "Times New Roman", serif; margin: 0 0 4px; }
  .cover p.sub { margin: 0; color: #636366; }
  h1:not(.title) { display: none; } /* the cover shows the title */
  h2 { font-size: 14pt; margin: 22px 0 8px; padding-top: 6px; border-top: 1px solid #eee; break-after: avoid; }
  h3 { font-size: 11.5pt; margin: 16px 0 6px; break-after: avoid; }
  p, li { orphans: 3; widows: 3; }
  blockquote { margin: 10px 0; padding: 8px 12px; background: #f6f6f6; border-left: 3px solid #FCE9A6; border-radius: 6px; color: #48484a; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 14px; font-size: 9pt; break-inside: auto; }
  th, td { text-align: left; vertical-align: top; padding: 5px 7px; border-bottom: 1px solid #e5e5ea; }
  th { background: #f2f2f7; font-weight: 600; }
  tr { break-inside: avoid; }
  code { font: 8.6pt/1.4 "SF Mono", Menlo, Consolas, monospace; background: #f2f2f7; padding: 1px 4px; border-radius: 4px; }
  pre { background: #f6f6f8; padding: 10px 12px; border-radius: 8px; overflow: hidden; white-space: pre; break-inside: avoid; }
  pre code { background: none; padding: 0; font-size: 6.9pt; line-height: 1.35; }
  a { color: #0b57d0; text-decoration: none; }
`;

function frontMatter(src) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(src);
  if (!m) return { meta: {}, body: src };
  const meta = Object.fromEntries(m[1].split("\n").map((l) => l.split(/:\s(.*)/s).slice(0, 2)).filter((p) => p.length === 2));
  return { meta, body: src.slice(m[0].length) };
}

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage();
for (const file of readdirSync(DOCS).filter((f) => f.endsWith(".md"))) {
  const { meta, body } = frontMatter(readFileSync(join(DOCS, file), "utf8"));
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${meta.title ?? file}</title><style>${css}</style></head><body>
    <header class="cover"><p class="kicker">PRIME Reader · ${new Date().toISOString().slice(0, 10)}</p><h1 class="title">${meta.title ?? file}</h1>${meta.subtitle ? `<p class="sub">${meta.subtitle}</p>` : ""}</header>
    ${marked.parse(body)}</body></html>`;
  await page.setContent(html, { waitUntil: "load" });
  const out = join(OUT, basename(file, ".md") + ".pdf");
  await page.pdf({ path: out, format: "A4", printBackground: true, displayHeaderFooter: true, headerTemplate: "<span></span>",
    footerTemplate: `<div style="width:100%;font-size:7pt;color:#999;padding:0 16mm;display:flex;justify-content:space-between"><span>${meta.title ?? file}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    margin: { top: "18mm", bottom: "20mm", left: "16mm", right: "16mm" } });
  console.log("wrote", out);
}
await browser.close();
writeFileSync(join(OUT, "README.md"), "PDF copies of the documents in `docs/`, built by `npm run docs:pdf`. Edit the Markdown, not these files.\n");
