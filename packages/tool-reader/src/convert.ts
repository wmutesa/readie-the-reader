// Turns other kinds of documents into PDFs at import time, so every reader tool (highlight, underline,
// strike-through, notes, pen, marker, eraser, search, define) works on them the same way.
//   text and Markdown, HTML pages and website links, Word (.docx) → typeset with standard PDF fonts,
//   keeping headings, bold, italic, links, nested lists, quotes, code, tables and pictures
import {
  BlendMode, fill, PDFArray, PDFDocument, PDFHexString, PDFName, popGraphicsState, pushGraphicsState, rectangle, rgb, setFillingRgbColor, StandardFonts,
  type PDFFont, type PDFPage, type RGB,
} from "pdf-lib";
import { webAddress } from "./webSource";

export type SourceType = "pdf" | "image" | "text" | "markdown" | "html" | "docx" | "web";

/** A piece of text with its inline style, as written in the original document. */
export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  /** The link's address, when the text is a link. */
  link?: string;
}

/**
 * The structure of a document, ready to typeset. `text` is always the plain text; `runs`, when there,
 * keep bold, italic, code and links.
 */
export type Block =
  | { kind: "heading"; level: number; text: string; runs?: Run[] }
  | { kind: "paragraph"; text: string; runs?: Run[] }
  | { kind: "item"; text: string; marker: string; level?: number; runs?: Run[] }
  | { kind: "quote"; text: string; runs?: Run[] }
  | { kind: "code"; text: string }
  | { kind: "rule" }
  | { kind: "table"; rows: Run[][][]; header: boolean }
  | { kind: "image"; src: string; alt?: string; data?: Uint8Array; mime?: string };

export interface Converted {
  /** The PDF the reader opens. */
  data: ArrayBuffer;
  name: string;
  sourceType: SourceType;
  sourceUrl?: string;
}

export { ACCEPTED_FILES } from "./fileTypes";

/** What kind of document a file is, from its type and name; null when it cannot be read. */
export function detectType(name: string, mime: string): Exclude<SourceType, "web" | "image"> | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (ext === "docx" || mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "docx";
  if (["md", "markdown"].includes(ext) || mime === "text/markdown") return "markdown";
  if (["html", "htm"].includes(ext) || mime === "text/html" || mime === "application/xhtml+xml") return "html";
  if (["txt", "text"].includes(ext) || mime.startsWith("text/")) return "text";
  return null;
}

// ---------------------------------------------------------------- reading documents into blocks

const plain = (runs: Run[]) => runs.map((r) => r.text).join("");
const sameStyle = (a: Run, b: Run) => !!a.bold === !!b.bold && !!a.italic === !!b.italic && !!a.code === !!b.code && a.link === b.link;
const styled = (runs: Run[]) => runs.some((r) => r.bold || r.italic || r.code || r.link);

/** Joins neighbouring runs with the same style and trims the ends. */
export function tidyRuns(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const last = out[out.length - 1];
    if (last && sameStyle(last, r)) last.text += r.text;
    else out.push({ ...r });
  }
  // Collapse spaces across run boundaries, and trim the start and end.
  for (let i = 0; i < out.length; i++) {
    out[i]!.text = out[i]!.text.replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n");
    if (i > 0 && out[i - 1]!.text.endsWith(" ") && out[i]!.text.startsWith(" ")) out[i]!.text = out[i]!.text.slice(1);
  }
  if (out[0]) out[0].text = out[0].text.replace(/^\s+/, "");
  const last = out[out.length - 1];
  if (last) last.text = last.text.replace(/\s+$/, "");
  return out.filter((r) => r.text !== "");
}

/** A text block, keeping `runs` only when they carry some style. */
function textBlock<K extends "heading" | "paragraph" | "quote">(kind: K, runs: Run[], extra: object = {}) {
  const tidy = tidyRuns(runs);
  const text = plain(tidy);
  return text ? ({ kind, text, ...extra, ...(styled(tidy) ? { runs: tidy } : {}) } as Extract<Block, { kind: K }>) : null;
}

/** Markdown's inline marks: **bold**, *italic*, `code`, [links](url). Images are left out here. */
export function markdownRuns(text: string): Run[] {
  const runs: Run[] = [];
  const re = /(`+)([^`]+?)\1|\*\*(.+?)\*\*|__(.+?)__|\*([^*\s][^*]*?)\*|(?<![\w])_([^_\s][^_]*?)_(?![\w])|!\[([^\]]*)\]\([^)]*\)|\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g;
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > at) runs.push({ text: text.slice(at, m.index) });
    if (m[2] !== undefined) runs.push({ text: m[2], code: true });
    else if (m[3] !== undefined || m[4] !== undefined) runs.push(...markdownRuns(m[3] ?? m[4]!).map((r) => ({ ...r, bold: true })));
    else if (m[5] !== undefined || m[6] !== undefined) runs.push(...markdownRuns(m[5] ?? m[6]!).map((r) => ({ ...r, italic: true })));
    else if (m[7] !== undefined) runs.push({ text: m[7] });
    else if (m[8] !== undefined) runs.push({ text: m[8], link: m[9] });
    at = m.index! + m[0].length;
  }
  if (at < text.length) runs.push({ text: text.slice(at) });
  return runs;
}

const splitRow = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function markdownToBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  let paragraph: string[] = [];
  const push = (b: Block | null) => b && blocks.push(b);
  const flush = () => {
    if (paragraph.length) push(textBlock("paragraph", markdownRuns(paragraph.join(" ").trim())));
    paragraph = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = /^\s*(```|~~~)/.exec(line);
    if (fence) {
      flush();
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i]!.trim().startsWith(fence[1]!); i++) code.push(lines[i]!);
      blocks.push({ kind: "code", text: code.join("\n") });
      continue;
    }
    // A table: a header row, a |---| row, then body rows.
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? "")) {
      flush();
      const rows = [splitRow(line)];
      for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]!); i++) rows.push(splitRow(lines[i]!));
      i--;
      blocks.push({ kind: "table", header: true, rows: rows.map((r) => r.map((c) => tidyRuns(markdownRuns(c)))) });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    const image = /^\s*!\[([^\]]*)\]\(([^)\s]+)[^)]*\)\s*$/.exec(line);
    if (heading) {
      flush();
      push(textBlock("heading", markdownRuns(heading[2]!.replace(/\s+#+\s*$/, "")), { level: heading[1]!.length }));
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
      blocks.push({ kind: "rule" });
    } else if (image) {
      flush();
      blocks.push({ kind: "image", src: image[2]!, alt: image[1] || undefined });
    } else if (item) {
      flush();
      const runs = tidyRuns(markdownRuns(item[3]!));
      const level = Math.min(3, Math.floor(item[1]!.replace(/\t/g, "    ").length / 2));
      blocks.push({ kind: "item", marker: /\d/.test(item[2]!) ? item[2]!.replace(")", ".") : "•", text: plain(runs), ...(level ? { level } : {}), ...(styled(runs) ? { runs } : {}) });
    } else if (/^\s*>/.test(line)) {
      flush();
      push(textBlock("quote", markdownRuns(line.replace(/^\s*>\s?/, ""))));
    } else if (line.trim() === "") flush();
    else paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

/** Plain text: paragraphs are separated by blank lines; line breaks inside a paragraph are kept. */
export function textToBlocks(text: string): Block[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+$/g, ""))
    .filter((p) => p.trim() !== "")
    .map((p) => ({ kind: "paragraph", text: p }));
}

const JUNK = "script,style,noscript,template,nav,header,footer,aside,form,iframe,svg,button,select,input,[hidden],[aria-hidden=true]";
const BLOCK_TAGS = new Set("address,article,aside,blockquote,dd,div,dl,dt,figcaption,figure,h1,h2,h3,h4,h5,h6,hr,li,main,ol,p,pre,section,table,ul,img,picture".split(","));

/** The text of an element with its inline styles (bold, italic, code, links, line breaks). */
function inlineRuns(node: Node, style: Omit<Run, "text"> = {}, base?: string): Run[] {
  const runs: Run[] = [];
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) runs.push({ text: (child.textContent ?? "").replace(/\s+/g, " "), ...style });
    else if (child.nodeType === 1) {
      const el = child as Element;
      const tag = el.tagName.toLowerCase();
      if (tag === "br") runs.push({ text: "\n", ...style });
      else if (tag === "img" || tag === "picture" || tag === "svg") continue;
      else {
        const next = { ...style };
        if (tag === "b" || tag === "strong" || (tag === "span" && /font-weight:\s*(bold|[6-9]00)/.test(el.getAttribute("style") ?? ""))) next.bold = true;
        if (tag === "i" || tag === "em" || tag === "cite" || tag === "dfn") next.italic = true;
        if (tag === "code" || tag === "kbd" || tag === "samp" || tag === "tt") next.code = true;
        if (tag === "a") {
          const href = el.getAttribute("href");
          if (href && !href.startsWith("#") && !href.startsWith("javascript:")) {
            try {
              next.link = new URL(href, base).toString();
            } catch {
              // a link that cannot be read stays plain text
            }
          }
        }
        runs.push(...inlineRuns(el, next, base));
      }
    }
  }
  return runs;
}

const hasBlockChildren = (el: Element) => Array.from(el.children).some((c) => BLOCK_TAGS.has(c.tagName.toLowerCase()));

/** The readable part of a web page or HTML file: its title, and its text, lists, tables and images in order. */
export function htmlToBlocks(html: string, baseUrl?: string): { title?: string; blocks: Block[] } {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const title = doc.querySelector("meta[property='og:title']")?.getAttribute("content")?.trim() || doc.title.trim() || undefined;
  const root = doc.querySelector("article") ?? doc.querySelector("main") ?? doc.querySelector("[role=main]") ?? doc.body;
  const media = new Set<string>();
  for (const node of root.querySelectorAll("video[src], audio[src], video source[src], audio source[src], iframe[src]")) {
    if (node.closest("[hidden], [aria-hidden=true]")) continue;
    const url = webAddress(node.getAttribute("src") ?? undefined, baseUrl);
    if (url) media.add(url);
    if (media.size >= 24) break;
  }
  doc.querySelectorAll(JUNK).forEach((el) => el.remove());
  const blocks: Block[] = [];
  const push = (b: Block | null) => b && blocks.push(b);
  const imageSrc = (img: Element) => {
    const src = img.getAttribute("src") || img.getAttribute("data-src") || img.querySelector?.("img")?.getAttribute("src") || "";
    if (!src || src.startsWith("data:image/svg")) return null;
    try {
      return src.startsWith("data:") ? src : new URL(src, baseUrl).toString();
    } catch {
      return null;
    }
  };
  const images = (el: Element) => {
    for (const img of Array.from(el.querySelectorAll("img"))) {
      const src = imageSrc(img);
      if (src) blocks.push({ kind: "image", src, alt: img.getAttribute("alt") || undefined });
    }
  };

  function list(el: Element, level: number) {
    const ordered = el.tagName.toLowerCase() === "ol";
    let n = Number(el.getAttribute("start") ?? 1);
    for (const li of Array.from(el.children).filter((c) => c.tagName.toLowerCase() === "li")) {
      const own = li.cloneNode(true) as Element;
      own.querySelectorAll("ul,ol").forEach((x) => x.remove());
      const runs = tidyRuns(inlineRuns(own, {}, baseUrl));
      const text = plain(runs);
      if (text) blocks.push({ kind: "item", marker: ordered ? `${n}.` : "•", text, ...(level ? { level } : {}), ...(styled(runs) ? { runs } : {}) });
      n++;
      for (const sub of Array.from(li.children).filter((c) => /^(ul|ol)$/i.test(c.tagName))) list(sub, Math.min(3, level + 1));
    }
  }

  function walk(el: Element) {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) push(textBlock("heading", inlineRuns(child, {}, baseUrl), { level: Number(tag[1]) }));
      else if (tag === "p" || tag === "dt" || tag === "dd") {
        push(textBlock("paragraph", inlineRuns(child, tag === "dt" ? { bold: true } : {}, baseUrl)));
        images(child);
      } else if (tag === "figcaption") push(textBlock("paragraph", inlineRuns(child, { italic: true }, baseUrl)));
      else if (tag === "ul" || tag === "ol") list(child, 0);
      else if (tag === "blockquote") {
        const parts = hasBlockChildren(child) ? Array.from(child.children) : [child];
        for (const part of parts) push(textBlock("quote", inlineRuns(part, {}, baseUrl)));
      } else if (tag === "pre") blocks.push({ kind: "code", text: (child.textContent ?? "").replace(/\s+$/, "") });
      else if (tag === "hr") blocks.push({ kind: "rule" });
      else if (tag === "img" || tag === "picture") {
        const src = imageSrc(child);
        if (src) blocks.push({ kind: "image", src, alt: (child.getAttribute("alt") ?? child.querySelector("img")?.getAttribute("alt")) || undefined });
      } else if (tag === "table") {
        const rows = Array.from(child.querySelectorAll("tr"))
          .map((tr) => Array.from(tr.children).map((cell) => tidyRuns(inlineRuns(cell, cell.tagName.toLowerCase() === "th" ? { bold: true } : {}, baseUrl))))
          .filter((r) => r.some((c) => c.length > 0));
        if (rows.length) blocks.push({ kind: "table", rows, header: !!child.querySelector("thead, tr:first-child > th") });
      } else if (hasBlockChildren(child)) walk(child);
      else if (["div", "section", "span", "li", "td", "figure", "main", "article"].includes(tag)) {
        push(textBlock("paragraph", inlineRuns(child, {}, baseUrl)));
        images(child);
      }
    }
  }
  walk(root);
  // A page with no structure at all: fall back to its visible text.
  if (!blocks.some((b) => b.kind !== "image")) blocks.push(...textToBlocks(root.textContent ?? ""));
  if (media.size) {
    blocks.push({ kind: "heading", level: 2, text: "Media from the source" });
    for (const link of media) {
      const text = `Open media from ${new URL(link).hostname}`;
      blocks.push({ kind: "paragraph", text, runs: [{ text, link }] });
    }
  }
  return { title, blocks };
}

// ---------------------------------------------------------------- images inside documents

export type ImageLoader = (src: string) => Promise<{ data: Uint8Array; mime: string } | null>;

/** Reads `data:` images (Word documents and some web pages carry their pictures this way). */
export function dataUrlImage(src: string): { data: Uint8Array; mime: string } | null {
  const m = /^data:(image\/[a-z+.-]+);base64,(.*)$/i.exec(src.trim());
  if (!m) return null;
  const bin = atob(m[2]!.replace(/\s+/g, ""));
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  return { data, mime: m[1]!.toLowerCase() };
}

/** Fills in the pictures of a document; those that cannot be loaded are left out. */
export async function loadImages(blocks: Block[], load: ImageLoader, limit = 24): Promise<Block[]> {
  let count = 0;
  const out: Block[] = [];
  for (const b of blocks) {
    if (b.kind !== "image") {
      out.push(b);
      continue;
    }
    if (count >= limit) continue;
    const got = await load(b.src).catch(() => null);
    if (got) {
      count++;
      out.push({ ...b, ...got });
    }
  }
  return out;
}

// ---------------------------------------------------------------- typesetting blocks into a PDF

/** Replaces characters the standard PDF fonts cannot show (they cover Western European text). */
export function sanitizeForFont(text: string, supported: ReadonlySet<number>): string {
  let out = "";
  for (const ch of text.replace(/\u00a0/g, " ").replace(/\t/g, "    ").replace(/[\u2009\u200a\u202f]/g, " ").replace(/\u200b|\u200c|\u200d|\ufeff/g, "")) {
    const code = ch.codePointAt(0)!;
    if (ch === "\n" || supported.has(code)) out += ch;
    else {
      const simple = ch.normalize("NFKD").replace(/[̀-ͯ]/g, "");
      out += [...simple].every((c) => supported.has(c.codePointAt(0)!)) && simple !== "" ? simple : "?";
    }
  }
  return out;
}

/** Breaks text into lines no wider than `width`, using `measure` for widths. Keeps explicit line breaks. */
export function wrapText(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const hard of text.split("\n")) {
    let line = "";
    for (const word of hard.split(/ +/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate) <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      // A word longer than the line is split where it must be.
      let rest = word;
      while (measure(rest) > width && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && measure(rest.slice(0, cut)) > width) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

export interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
  mono: PDFFont;
  monoBold: PDFFont;
  sans: PDFFont;
  sansBold: PDFFont;
  /** Greek letters and math signs (λ, μ, ≤, ∞, →) that the text fonts do not have. */
  symbol: PDFFont;
}

/**
 * The standard PDF fonts (Times, Helvetica, Courier). The reader's text layer has fonts with exactly
 * the same letter widths, which is what keeps selection exact on converted documents.
 */
export async function embedFonts(doc: PDFDocument): Promise<Fonts> {
  return {
    regular: await doc.embedFont(StandardFonts.TimesRoman),
    bold: await doc.embedFont(StandardFonts.TimesRomanBold),
    italic: await doc.embedFont(StandardFonts.TimesRomanItalic),
    boldItalic: await doc.embedFont(StandardFonts.TimesRomanBoldItalic),
    mono: await doc.embedFont(StandardFonts.Courier),
    monoBold: await doc.embedFont(StandardFonts.CourierBold),
    sans: await doc.embedFont(StandardFonts.Helvetica),
    sansBold: await doc.embedFont(StandardFonts.HelveticaBold),
    symbol: await doc.embedFont(StandardFonts.Symbol),
  };
}

const PAGE: [number, number] = [612, 792]; // US Letter
const MARGIN = 72;
const BOTTOM = 76;
const INK = rgb(0.08, 0.08, 0.09);
const MUTED = rgb(0.4, 0.4, 0.43);
const LINK = rgb(0.09, 0.33, 0.72);
const LINE = rgb(0.84, 0.84, 0.86);
const BODY = 11.5;

interface Piece {
  text: string;
  font: PDFFont;
  size: number;
  color: RGB;
  link?: string;
}
interface Line {
  pieces: Piece[];
  width: number;
}
interface TextStyle {
  family: "serif" | "sans";
  size: number;
  bold?: boolean;
  italic?: boolean;
  color?: RGB;
}

function fontFor(fonts: Fonts, base: TextStyle, run: Run): PDFFont {
  const bold = base.bold || run.bold;
  const italic = base.italic || run.italic;
  if (run.code) return bold ? fonts.monoBold : fonts.mono;
  if (base.family === "sans") return bold ? fonts.sansBold : fonts.sans;
  return bold && italic ? fonts.boldItalic : bold ? fonts.bold : italic ? fonts.italic : fonts.regular;
}

/** Splits a word into parts by font: the text font where it has the letter, else Symbol, else a simpler letter. */
function fontParts(word: string, font: PDFFont, symbol: PDFFont, charset: (f: PDFFont) => Set<number>): { text: string; font: PDFFont }[] {
  const parts: { text: string; font: PDFFont }[] = [];
  const main = charset(font);
  const sym = charset(symbol);
  for (const ch of word) {
    const code = ch.codePointAt(0)!;
    let use = font;
    let text = ch;
    if (!main.has(code)) {
      if (sym.has(code)) use = symbol;
      else text = sanitizeForFont(ch, main);
    }
    const last = parts[parts.length - 1];
    if (last && last.font === use) last.text += text;
    else parts.push({ text, font: use });
  }
  return parts;
}

/** Breaks styled runs into lines that fit `width`. */
function breakRuns(runs: Run[], fonts: Fonts, base: TextStyle, width: number, charset: (f: PDFFont) => Set<number>): Line[] {
  const lines: Line[] = [];
  let line: Piece[] = [];
  let lineWidth = 0;
  let space: Piece | null = null;
  const finish = () => {
    lines.push({ pieces: line, width: lineWidth });
    line = [];
    lineWidth = 0;
    space = null;
  };
  const add = (p: Piece, w: number) => {
    const last = line[line.length - 1];
    if (last && last.font === p.font && last.size === p.size && last.color === p.color && last.link === p.link) last.text += p.text;
    else line.push({ ...p });
    lineWidth += w;
  };
  for (const run of runs) {
    const font = fontFor(fonts, base, run);
    const size = run.code ? base.size * 0.9 : base.size;
    const link = webAddress(run.link);
    const color = link ? LINK : (base.color ?? INK);
    const text = run.text.replace(/\u00a0/g, " ").replace(/\t/g, "    ").replace(/[\u2009\u200a\u202f]/g, " ").replace(/\u200b|\u200c|\u200d|\ufeff/g, "");
    for (const token of text.split(/(\n| +)/)) {
      if (token === "") continue;
      if (token === "\n") {
        finish();
        continue;
      }
      if (token.trim() === "") {
        if (line.length) space = { text: " ", font, size, color, link };
        continue;
      }
      const measure = (s: string) => font.widthOfTextAtSize(s, size);
      const parts = fontParts(token, font, fonts.symbol, charset);
      const partsWidth = parts.reduce((w, part) => w + part.font.widthOfTextAtSize(part.text, size), 0);
      const spaceWidth = space ? measure(" ") : 0;
      if (line.length && lineWidth + spaceWidth + partsWidth > width + 0.01) finish();
      if (space && line.length) add(space, spaceWidth);
      space = null;
      if (parts.length > 1 || parts[0]!.font !== font) {
        // A word with Greek or math signs: each part in the font that has it.
        for (const part of parts) add({ text: part.text, font: part.font, size, color, link }, part.font.widthOfTextAtSize(part.text, size));
        continue;
      }
      let word = parts[0]!.text;
      // A word longer than a whole line is split where it must be.
      while (measure(word) > width - lineWidth && word.length > 1) {
        let cut = word.length - 1;
        while (cut > 1 && measure(word.slice(0, cut)) > width - lineWidth) cut--;
        add({ text: word.slice(0, cut), font, size, color, link }, measure(word.slice(0, cut)));
        finish();
        word = word.slice(cut);
      }
      add({ text: word, font, size, color, link }, measure(word));
    }
  }
  if (line.length || lines.length === 0) finish();
  return lines;
}

const asRuns = (b: { text: string; runs?: Run[] }): Run[] => b.runs ?? [{ text: b.text }];

/** Typesets blocks onto new pages at the end of `doc`. */
export async function layoutBlocks(doc: PDFDocument, fonts: Fonts, blocks: Block[], header?: { title?: string; subtitle?: string }) {
  const width = PAGE[0] - MARGIN * 2;
  let page: PDFPage = doc.addPage(PAGE);
  let y = PAGE[1] - MARGIN;
  let previous: Block["kind"] | "start" = "start";
  const charsets = new Map<PDFFont, Set<number>>();
  const charset = (font: PDFFont) => {
    let set = charsets.get(font);
    if (!set) charsets.set(font, (set = new Set(font.getCharacterSet())));
    return set;
  };
  const newPage = () => {
    page = doc.addPage(PAGE);
    y = PAGE[1] - MARGIN;
  };
  const room = (h: number) => {
    if (y - h < BOTTOM && y < PAGE[1] - MARGIN - 1) newPage();
  };

  function drawLine(l: Line, x: number, baseline: number) {
    let at = x;
    for (const p of l.pieces) {
      if (p.text) page.drawText(p.text, { x: at, y: baseline, size: p.size, font: p.font, color: p.color });
      const pieceWidth = p.font.widthOfTextAtSize(p.text, p.size);
      if (p.link && pieceWidth > 0) {
        // PDF URI actions use URL bytes, without the UTF-16 BOM of a PDF text string.
        const uri = Array.from(new TextEncoder().encode(p.link), (byte) => byte.toString(16).padStart(2, "0")).join("");
        const annotation = doc.context.obj({
          Type: "Annot",
          Subtype: "Link",
          Rect: [at, baseline - p.size * 0.25, at + pieceWidth, baseline + p.size],
          Border: [0, 0, 0],
          A: { S: "URI", URI: PDFHexString.of(uri) },
        });
        page.node.addAnnot(doc.context.register(annotation));
      }
      at += pieceWidth;
    }
  }

  /** Writes styled text; returns nothing, moves y down. `keep` lines must stay on the same page as the first. */
  function text(runs: Run[], style: TextStyle, opts: { indent?: number; leading?: number; before?: number; after?: number; marker?: string; keep?: number; bar?: boolean } = {}) {
    const indent = opts.indent ?? 0;
    const leading = style.size * (opts.leading ?? 1.5);
    const lines = breakRuns(runs, fonts, style, width - indent, charset);
    if (y < PAGE[1] - MARGIN - 1) y -= opts.before ?? 0;
    room(leading * Math.min(lines.length, opts.keep ?? 2));
    lines.forEach((l, i) => {
      if (y - leading < BOTTOM) newPage();
      const top = y;
      y -= leading;
      const baseline = y + (leading - style.size) / 2 + style.size * 0.22;
      if (opts.bar) page.drawRectangle({ x: MARGIN + 1, y: y, width: 2.2, height: top - y, color: LINE });
      if (i === 0 && opts.marker) {
        const font = style.bold ? fonts.bold : fonts.regular;
        const m = sanitizeForFont(opts.marker, charset(font));
        page.drawText(m, { x: MARGIN + indent - 6 - font.widthOfTextAtSize(m, style.size), y: baseline, size: style.size, font, color: style.color ?? INK });
      }
      drawLine(l, MARGIN + indent, baseline);
    });
    y -= opts.after ?? 0;
  }

  function codeBlock(source: string) {
    const size = 9.2;
    const leading = size * 1.45;
    const pad = 9;
    const lines = wrapText(sanitizeForFont(source.replace(/\s+$/, ""), charset(fonts.mono)), width - pad * 2, (s) => fonts.mono.widthOfTextAtSize(s, size));
    y -= 4;
    // A short block stays in one piece: it moves to the next page rather than splitting.
    const whole = lines.length * leading + pad * 2;
    if (whole < (PAGE[1] - MARGIN - BOTTOM) / 2 && y - whole < BOTTOM) newPage();
    let i = 0;
    while (i < lines.length) {
      room(leading * 2 + pad * 2);
      const fit = Math.max(1, Math.floor((y - BOTTOM - pad * 2) / leading));
      const chunk = lines.slice(i, i + fit);
      const h = chunk.length * leading + pad * 2;
      page.drawRectangle({ x: MARGIN, y: y - h, width, height: h, color: rgb(0.955, 0.955, 0.962) });
      let line = y - pad;
      for (const l of chunk) {
        line -= leading;
        if (l) page.drawText(l, { x: MARGIN + pad, y: line + (leading - size) / 2 + size * 0.22, size, font: fonts.mono, color: INK });
      }
      y -= h;
      i += chunk.length;
      if (i < lines.length) newPage();
    }
    y -= 10;
  }

  function table(rows: Run[][][], header: boolean) {
    const size = 9.5;
    const leading = size * 1.4;
    const pad = 5;
    const cols = Math.max(...rows.map((r) => r.length));
    const style = (bold: boolean): TextStyle => ({ family: "serif", size, bold });
    // Column widths: what each column needs on one line, shrunk evenly when the table is too wide.
    const natural = Array.from({ length: cols }, (_, c) =>
      Math.max(24, ...rows.map((r, ri) => Math.max(...breakRuns(r[c] ?? [], fonts, style(header && ri === 0), 10_000, charset).map((l) => l.width)) + pad * 2 + 2)),
    );
    // The table spans the text width; each column gets a share by what it needs (but at least its longest word).
    const total = natural.reduce((a, b) => a + b, 0);
    const shares = natural.map((n) => Math.max(36, (n / total) * width));
    const shareTotal = shares.reduce((a, b) => a + b, 0);
    const cw = shares.map((w) => (w / shareTotal) * width);
    const tableWidth = cw.reduce((a, b) => a + b, 0);
    y -= 4;
    rows.forEach((row, ri) => {
      const isHead = header && ri === 0;
      const cells = cw.map((w, c) => breakRuns(row[c] ?? [], fonts, style(isHead), w - pad * 2, charset));
      const h = Math.max(...cells.map((l) => l.length)) * leading + pad * 2;
      if (y - h < BOTTOM) newPage();
      if (isHead) page.drawRectangle({ x: MARGIN, y: y - h, width: tableWidth, height: h, color: rgb(0.95, 0.95, 0.955) });
      let x = MARGIN;
      cells.forEach((lines, c) => {
        let line = y - pad;
        for (const l of lines) {
          line -= leading;
          drawLine(l, x + pad, line + (leading - size) / 2 + size * 0.22);
        }
        x += cw[c]!;
      });
      const edge = ri === 0 || ri === rows.length - 1 ? INK : LINE;
      if (ri === 0) page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + tableWidth, y }, thickness: 0.8, color: INK });
      y -= h;
      page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + tableWidth, y }, thickness: isHead || ri === rows.length - 1 ? 0.8 : 0.4, color: isHead ? INK : edge });
    });
    y -= 12;
  }

  async function image(b: Extract<Block, { kind: "image" }>) {
    if (!b.data) return;
    let embedded;
    try {
      if (b.mime === "image/jpeg" || b.mime === "image/jpg") embedded = await doc.embedJpg(b.data);
      else if (b.mime === "image/png") embedded = await doc.embedPng(b.data);
      else embedded = await doc.embedPng(await toPng(b.data.slice().buffer as ArrayBuffer, b.mime ?? "image/png"));
    } catch {
      return;
    }
    if (embedded.width < 48 && embedded.height < 48) return; // icons and tracking pixels
    const maxH = PAGE[1] - MARGIN - BOTTOM - 20;
    let w = Math.min(width, embedded.width * 0.75);
    let h = (w / embedded.width) * embedded.height;
    if (h > maxH) {
      w *= maxH / h;
      h = maxH;
    }
    y -= 6;
    if (y - h < BOTTOM) newPage();
    page.drawImage(embedded, { x: MARGIN + (width - w) / 2, y: y - h, width: w, height: h });
    y -= h + 12;
  }

  if (header?.title) {
    text([{ text: header.title }], { family: "serif", size: 24, bold: true }, { leading: 1.22, after: 6, keep: 3 });
    if (header.subtitle) text([{ text: header.subtitle }], { family: "sans", size: 8.5, color: MUTED }, { leading: 1.4, after: 10 });
    page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE[0] - MARGIN, y }, thickness: 0.6, color: LINE });
    y -= 20;
  }

  const same = (a: string, b: string) => a.replace(/\W+/g, " ").trim().toLowerCase() === b.replace(/\W+/g, " ").trim().toLowerCase();
  const firstText = blocks.findIndex((b) => b.kind !== "image");
  for (const [index, block] of blocks.entries()) {
    // The page's own first heading usually repeats its title: show it once.
    if (index === firstText && header?.title && block.kind === "heading" && same(block.text, header.title)) continue;
    switch (block.kind) {
      case "heading": {
        const size = [0, 20, 16, 13.5, 12, 11, 11][block.level] ?? 11;
        const before = [0, 18, 16, 12, 10, 8, 8][block.level] ?? 8;
        // A heading always has at least two lines of its section with it.
        room(size * 1.3 + BODY * 1.5 * 2 + before);
        text(asRuns(block), { family: "sans", size, bold: true }, { leading: 1.28, before, after: 5, keep: 3 });
        break;
      }
      case "paragraph":
        text(asRuns(block), { family: "serif", size: BODY }, { before: previous === "item" ? 6 : 0, after: 8 });
        break;
      case "item": {
        const level = block.level ?? 0;
        const marker = block.marker === "•" ? ["•", "–", "·", "–"][level]! : block.marker;
        text(asRuns(block), { family: "serif", size: BODY }, { indent: 22 + level * 18, marker, before: previous !== "item" ? 2 : 0, after: 3 });
        break;
      }
      case "quote":
        text(asRuns(block), { family: "serif", size: BODY, italic: true, color: rgb(0.24, 0.24, 0.26) }, { indent: 16, bar: true, before: 4, after: 10 });
        break;
      case "code":
        codeBlock(block.text);
        break;
      case "table":
        table(block.rows, block.header);
        break;
      case "image":
        await image(block);
        break;
      case "rule":
        room(24);
        y -= 10;
        page.drawLine({ start: { x: MARGIN + width * 0.3, y }, end: { x: MARGIN + width * 0.7, y }, thickness: 0.6, color: LINE });
        y -= 14;
        break;
    }
    previous = block.kind;
  }
}

/**
 * Dark downloads: a white "difference" layer over each page turns white paper black and black text
 * white, just as the reader shows it in dark mode. Pages before `from` are left as they are.
 */
export function invertPages(doc: PDFDocument, from = 0) {
  doc.getPages().slice(from).forEach((p) => {
    const box = p.getMediaBox();
    // PDF paper is "nothing", not white: paint a white sheet under the page first, so every viewer
    // has something to invert.
    const sheet = doc.context.register(
      doc.context.contentStream([pushGraphicsState(), setFillingRgbColor(1, 1, 1), rectangle(box.x, box.y, box.width, box.height), fill(), popGraphicsState()]),
    );
    const contents = p.node.Contents();
    if (contents instanceof PDFArray) contents.insert(0, sheet);
    else {
      const existing = p.node.get(PDFName.of("Contents"));
      p.node.set(PDFName.of("Contents"), existing ? doc.context.obj([sheet, existing]) : doc.context.obj([sheet]));
    }
    p.drawRectangle({ x: box.x, y: box.y, width: box.width, height: box.height, color: rgb(1, 1, 1), blendMode: BlendMode.Difference });
  });
}

/** Page numbers at the foot of every page: "2 / 7". */
function numberPages(doc: PDFDocument, font: PDFFont) {
  const pages = doc.getPages();
  if (pages.length < 2) return;
  pages.forEach((p, i) => {
    const label = `${i + 1} / ${pages.length}`;
    p.drawText(label, { x: (PAGE[0] - font.widthOfTextAtSize(label, 8)) / 2, y: 36, size: 8, font, color: MUTED });
  });
}

export async function blocksToPdf(blocks: Block[], header?: { title?: string; subtitle?: string }, options: { dark?: boolean } = {}): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  if (header?.title) doc.setTitle(header.title);
  doc.setProducer("Readie");
  const fonts = await embedFonts(doc);
  await layoutBlocks(doc, fonts, blocks.length > 0 ? blocks : [{ kind: "paragraph", text: "(This document has no readable text.)" }], header);
  numberPages(doc, fonts.sans);
  if (options.dark) invertPages(doc);
  const bytes = await doc.save();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

// ---------------------------------------------------------------- images

async function toPng(bytes: ArrayBuffer, mime: string): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(new Blob([bytes], { type: mime }));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read the image."))), "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}


// ---------------------------------------------------------------- files and links

export async function convertFile(file: File): Promise<Converted> {
  const type = detectType(file.name, file.type);
  if (!type) throw new Error(`“${file.name}” is not a kind of file Readie can open. Try PDF, Word (.docx), HTML, text or Markdown.`);
  const bytes = await file.arrayBuffer();
  const base = { name: file.name, sourceType: type };
  switch (type) {
    case "pdf":
      return { ...base, data: bytes };
    case "markdown":
      return { ...base, data: await blocksToPdf(await loadImages(markdownToBlocks(await file.text()), async (src) => dataUrlImage(src))) };
    case "text":
      return { ...base, data: await blocksToPdf(textToBlocks(await file.text())) };
    case "html": {
      const { title, blocks } = htmlToBlocks(await file.text());
      return { ...base, data: await blocksToPdf(await loadImages(blocks, async (src) => dataUrlImage(src)), { title, subtitle: file.name }) };
    }
    case "docx": {
      // mammoth reads the Word file's structure (headings, bold, italic, lists, tables) and its pictures.
      const { default: mammoth } = await import("mammoth/mammoth.browser.js");
      const { value } = await mammoth.convertToHtml({ arrayBuffer: bytes });
      const { blocks } = htmlToBlocks(`<article>${value}</article>`);
      return { ...base, data: await blocksToPdf(await loadImages(blocks, async (src) => dataUrlImage(src))) };
    }
  }
}

/** Adds https:// when the reader typed just "example.com/page". */
export function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only web links (http or https) can be opened.");
  return url.toString();
}

/**
 * Opens a web link. The page is fetched by Readie's own server (/api/fetch on this site), since
 * browsers do not let one site read another; the browser itself only talks to this site.
 */
/** Turns a failed answer into one short sentence (never a raw HTML error page). */
export function linkErrorMessage(status: number, body: string): string {
  const text = body.trim();
  if (text && !/^<!doctype|^<html|<body|<head/i.test(text) && text.length < 300) return text;
  if (status === 504 || status === 524) return "The site took too long to answer. Try again in a moment.";
  return `The link could not be opened (error ${status}). Check the address, or try again in a moment.`;
}

/** What a download really is, judged by its first bytes, then by the type the site gave. */
export function sniffType(bytes: Uint8Array, declared: string, name: string): "pdf" | "docx" | "image" | "html" | "markdown" | "text" {
  const head = new TextDecoder().decode(bytes.subarray(0, 1024));
  if (head.trimStart().startsWith("%PDF")) return "pdf";
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && (/\.docx$/i.test(name) || declared.includes("wordprocessingml") || head.includes("word/"))) return "docx";
  if (declared.startsWith("image/") || (bytes[0] === 0x89 && bytes[1] === 0x50) || (bytes[0] === 0xff && bytes[1] === 0xd8)) return "image";
  if (declared.includes("html") || /<!doctype html|<html|<head|<body/i.test(head)) return "html";
  if (declared === "text/markdown" || /\.(md|markdown)$/i.test(name)) return "markdown";
  return "text";
}

/**
 * Where links are fetched. On the web it is this site's own /api/fetch; the desktop app has no server
 * of its own, so its build sets VITE_LINK_FETCHER to the reader's address and asks that one.
 */
const LINK_FETCHER = ((import.meta.env.VITE_LINK_FETCHER as string | undefined) ?? "").replace(/\/$/, "");
const fetchLink = (target: string) => fetch(`${LINK_FETCHER ? `${LINK_FETCHER}/` : "/"}api/fetch?url=${encodeURIComponent(target)}`, { headers: { "X-Readie": "1" } });

/** A picture on a web page, fetched through this site's own /api/fetch (never straight from the browser). */
const webImage: ImageLoader = async (src) => {
  if (src.startsWith("data:")) return dataUrlImage(src);
  if (!/^https?:/i.test(src) || /\.svg(\?|$)/i.test(src)) return null;
  const response = await fetchLink(src);
  if (!response.ok) return null;
  const declared = (response.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const data = new Uint8Array(await response.arrayBuffer());
  if (data.length < 200 || data.length > 8 * 1024 * 1024) return null;
  const mime = data[0] === 0xff && data[1] === 0xd8 ? "image/jpeg" : data[0] === 0x89 && data[1] === 0x50 ? "image/png" : declared.startsWith("image/") && !declared.includes("svg") ? declared : null;
  return mime ? { data, mime } : null;
};

export async function convertUrl(input: string): Promise<Converted> {
  const url = normalizeUrl(input);
  if (!webAddress(url)) throw new Error("Use a web link without a username or password.");
  const source = new URL(url);
  const title = ["canva.com", "www.canva.com"].includes(source.hostname) && source.pathname.startsWith("/design/")
    ? "Canva design"
    : source.hostname === "docs.google.com" && source.pathname.startsWith("/presentation/")
      ? "Google Slides presentation"
      : null;
  if (title) {
    const label = `Open the original ${title}`;
    const blocks: Block[] = [
      { kind: "paragraph", text: label, runs: [{ text: label, link: url }] },
      { kind: "paragraph", text: "Use the original for slides, links and playable media. This page gives you a place to keep notes and annotations about the source." },
    ];
    return { name: title, data: await blocksToPdf(blocks, { title }), sourceType: "web", sourceUrl: url };
  }
  let response: Response;
  try {
    response = await fetchLink(url);
  } catch {
    throw new Error("You seem to be offline, so the link could not be opened.");
  }
  if (!response.ok) throw new Error(linkErrorMessage(response.status, await response.text().catch(() => "")));
  const declared = (response.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const finalUrl = response.headers.get("x-final-url") || url;
  const host = new URL(finalUrl).hostname.replace(/^www\./, "");
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch {
    throw new Error("The link download did not finish. Check your connection and try again.");
  }
  if (bytes.length === 0) throw new Error("The link opened, but the page was empty.");
  const pathName = decodeURIComponent(new URL(finalUrl).pathname.split("/").filter(Boolean).pop() ?? "");
  const base = { sourceType: "web" as const, sourceUrl: finalUrl };
  const kind = sniffType(bytes, declared, pathName);
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  if (kind === "pdf") return { ...base, name: pathName || `${host}.pdf`, data };
  if (kind === "image") throw new Error("That link is a picture. Readie opens documents: PDFs, Word files, web pages and text.");
  if (kind === "docx") {
    const converted = await convertFile(new File([data], pathName || `${host}.docx`, { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
    return { ...converted, ...base };
  }
  const text = new TextDecoder().decode(bytes);
  if (kind === "html") {
    const { title, blocks } = htmlToBlocks(text, finalUrl);
    if (!blocks.some((b) => b.kind !== "image")) throw new Error("This page has no readable text (it may need JavaScript or a login).");
    const withImages = await loadImages(blocks, webImage, 16);
    return { ...base, name: title || host, data: await blocksToPdf(withImages, { title: title || host, subtitle: finalUrl }) };
  }
  const blocks = kind === "markdown" ? markdownToBlocks(text) : textToBlocks(text);
  return { ...base, name: pathName || host, data: await blocksToPdf(blocks, { title: pathName || host, subtitle: finalUrl }) };
}
