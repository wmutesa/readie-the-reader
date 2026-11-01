// Turns other kinds of documents into PDFs at import time, so every reader tool (highlight, underline,
// strike-through, notes, pen, marker, eraser, search, define) works on them the same way.
//   text and Markdown, HTML pages and website links, Word (.docx) → typeset with standard PDF fonts
//   images → one page each
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";

export type SourceType = "pdf" | "image" | "text" | "markdown" | "html" | "docx" | "web";

export type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "item"; text: string; marker: string }
  | { kind: "quote"; text: string }
  | { kind: "code"; text: string }
  | { kind: "rule" };

export interface Converted {
  /** The PDF the reader opens. */
  data: ArrayBuffer;
  name: string;
  sourceType: SourceType;
  sourceUrl?: string;
}

export const ACCEPTED_FILES =
  ".pdf,.png,.jpg,.jpeg,.gif,.webp,.bmp,.txt,.text,.md,.markdown,.html,.htm,.docx," +
  "application/pdf,image/*,text/plain,text/markdown,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** What kind of document a file is, from its type and name; null when it cannot be read. */
export function detectType(name: string, mime: string): Exclude<SourceType, "web"> | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "bmp"].includes(ext)) return "image";
  if (ext === "docx" || mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "docx";
  if (["md", "markdown"].includes(ext) || mime === "text/markdown") return "markdown";
  if (["html", "htm"].includes(ext) || mime === "text/html" || mime === "application/xhtml+xml") return "html";
  if (["txt", "text"].includes(ext) || mime.startsWith("text/")) return "text";
  return null;
}

// ---------------------------------------------------------------- reading documents into blocks

/** Removes Markdown's inline marks: **bold**, *italic*, `code`, [links](url), images. */
export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(\*|_)(.+?)\1/g, "$2")
    .replace(/`([^`]+)`/g, "$1");
}

export function markdownToBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", text: stripInlineMarkdown(paragraph.join(" ").trim()) });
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
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const item = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: "heading", level: heading[1]!.length, text: stripInlineMarkdown(heading[2]!.replace(/\s+#+\s*$/, "")) });
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
      blocks.push({ kind: "rule" });
    } else if (item) {
      flush();
      blocks.push({ kind: "item", marker: /\d/.test(item[1]!) ? item[1]!.replace(")", ".") : "•", text: stripInlineMarkdown(item[2]!) });
    } else if (/^\s*>/.test(line)) {
      flush();
      blocks.push({ kind: "quote", text: stripInlineMarkdown(line.replace(/^\s*>\s?/, "")) });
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

/** The readable part of a web page or HTML file: its title and its text in order. */
export function htmlToBlocks(html: string): { title?: string; blocks: Block[] } {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const title = doc.querySelector("meta[property='og:title']")?.getAttribute("content")?.trim() || doc.title.trim() || undefined;
  doc.querySelectorAll(JUNK).forEach((el) => el.remove());
  const root = doc.querySelector("article") ?? doc.querySelector("main") ?? doc.querySelector("[role=main]") ?? doc.body;
  const blocks: Block[] = [];
  const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

  function walk(el: Element) {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        const text = clean(child.textContent);
        if (text) blocks.push({ kind: "heading", level: Number(tag[1]), text });
      } else if (tag === "p" || tag === "figcaption" || tag === "dt" || tag === "dd") {
        const text = clean(child.textContent);
        if (text) blocks.push({ kind: "paragraph", text });
      } else if (tag === "ul" || tag === "ol") {
        Array.from(child.children)
          .filter((li) => li.tagName.toLowerCase() === "li")
          .forEach((li, i) => {
            const text = clean(li.textContent);
            if (text) blocks.push({ kind: "item", marker: tag === "ol" ? `${i + 1}.` : "•", text });
          });
      } else if (tag === "blockquote") {
        const text = clean(child.textContent);
        if (text) blocks.push({ kind: "quote", text });
      } else if (tag === "pre") {
        blocks.push({ kind: "code", text: (child.textContent ?? "").replace(/\s+$/, "") });
      } else if (tag === "hr") blocks.push({ kind: "rule" });
      else if (tag === "table") {
        for (const row of Array.from(child.querySelectorAll("tr"))) {
          const text = Array.from(row.children).map((c) => clean(c.textContent)).filter(Boolean).join("  |  ");
          if (text) blocks.push({ kind: "paragraph", text });
        }
      } else if (child.children.length > 0) walk(child);
      else {
        const text = clean(child.textContent);
        if (text && ["div", "section", "span", "li", "td"].includes(tag)) blocks.push({ kind: "paragraph", text });
      }
    }
  }
  walk(root);
  // A page with no structure at all: fall back to its visible text.
  if (blocks.length === 0) blocks.push(...textToBlocks(root.textContent ?? ""));
  return { title, blocks };
}

// ---------------------------------------------------------------- typesetting blocks into a PDF

/** Replaces characters the standard PDF fonts cannot show (they cover Western European text). */
export function sanitizeForFont(text: string, supported: ReadonlySet<number>): string {
  let out = "";
  for (const ch of text.replace(/\u00a0/g, " ").replace(/\t/g, "    ")) {
    const code = ch.codePointAt(0)!;
    if (ch === "\n" || supported.has(code)) out += ch;
    else {
      const plain = ch.normalize("NFKD").replace(/[̀-ͯ]/g, "");
      out += [...plain].every((c) => supported.has(c.codePointAt(0)!)) && plain !== "" ? plain : "?";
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
  mono: PDFFont;
}

export async function embedFonts(doc: PDFDocument): Promise<Fonts> {
  return {
    regular: await doc.embedFont(StandardFonts.TimesRoman),
    bold: await doc.embedFont(StandardFonts.TimesRomanBold),
    italic: await doc.embedFont(StandardFonts.TimesRomanItalic),
    mono: await doc.embedFont(StandardFonts.Courier),
  };
}

const PAGE: [number, number] = [612, 792]; // US Letter
const MARGIN = 72;

/** Typesets blocks onto new pages at the end of `doc`. */
export function layoutBlocks(doc: PDFDocument, fonts: Fonts, blocks: Block[], header?: { title?: string; subtitle?: string }) {
  const width = PAGE[0] - MARGIN * 2;
  let page: PDFPage = doc.addPage(PAGE);
  let y = PAGE[1] - MARGIN;
  const charsets = new Map<PDFFont, Set<number>>();
  const charset = (font: PDFFont) => {
    let set = charsets.get(font);
    if (!set) charsets.set(font, (set = new Set(font.getCharacterSet())));
    return set;
  };

  function write(text: string, font: PDFFont, size: number, opts: { indent?: number; leading?: number; before?: number; after?: number; marker?: string; color?: [number, number, number] } = {}) {
    const indent = opts.indent ?? 0;
    const leading = size * (opts.leading ?? 1.45);
    y -= opts.before ?? 0;
    const clean = sanitizeForFont(text, charset(font));
    const lines = wrapText(clean, width - indent, (s) => font.widthOfTextAtSize(s, size));
    lines.forEach((line, i) => {
      if (y - leading < MARGIN) {
        page = doc.addPage(PAGE);
        y = PAGE[1] - MARGIN;
      }
      y -= leading;
      const color = opts.color ? rgb(...opts.color) : rgb(0.08, 0.08, 0.09);
      if (i === 0 && opts.marker) page.drawText(sanitizeForFont(opts.marker, charset(font)), { x: MARGIN + indent - 16, y, size, font, color });
      if (line) page.drawText(line, { x: MARGIN + indent, y, size, font, color });
    });
    y -= opts.after ?? 0;
  }

  if (header?.title) write(header.title, fonts.bold, 22, { leading: 1.25, after: 4 });
  if (header?.subtitle) write(header.subtitle, fonts.regular, 9, { after: 14, color: [0.42, 0.42, 0.45] });

  for (const block of blocks) {
    switch (block.kind) {
      case "heading": {
        const size = [0, 19, 16, 14, 12.5, 12, 12][block.level] ?? 12;
        write(block.text, fonts.bold, size, { leading: 1.3, before: 10, after: 3 });
        break;
      }
      case "paragraph":
        write(block.text, fonts.regular, 12, { after: 7 });
        break;
      case "item":
        write(block.text, fonts.regular, 12, { indent: 20, marker: block.marker, after: 3 });
        break;
      case "quote":
        write(block.text, fonts.italic, 12, { indent: 24, before: 2, after: 8, color: [0.3, 0.3, 0.32] });
        break;
      case "code":
        write(block.text, fonts.mono, 9.5, { leading: 1.35, before: 2, after: 8 });
        break;
      case "rule":
        y -= 8;
        page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE[0] - MARGIN, y }, thickness: 0.6, color: rgb(0.7, 0.7, 0.7) });
        y -= 10;
        break;
    }
  }
}

export async function blocksToPdf(blocks: Block[], header?: { title?: string; subtitle?: string }): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  if (header?.title) doc.setTitle(header.title);
  doc.setProducer("PRIME Reader");
  const fonts = await embedFonts(doc);
  layoutBlocks(doc, fonts, blocks.length > 0 ? blocks : [{ kind: "paragraph", text: "(This document has no readable text.)" }], header);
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

/** One page the size of the image (at 96 dpi), at most 1440 points on its longest side. */
export async function imageToPdf(bytes: ArrayBuffer, mime: string): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  doc.setProducer("PRIME Reader");
  const image = mime === "image/jpeg" ? await doc.embedJpg(bytes) : mime === "image/png" ? await doc.embedPng(bytes) : await doc.embedPng(await toPng(bytes, mime));
  const fit = Math.min(1, 1440 / Math.max(image.width * 0.75, image.height * 0.75));
  const [w, h] = [image.width * 0.75 * fit, image.height * 0.75 * fit];
  doc.addPage([w, h]).drawImage(image, { x: 0, y: 0, width: w, height: h });
  const out = await doc.save();
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}

// ---------------------------------------------------------------- files and links

const imageMime = (name: string, mime: string) => {
  if (mime.startsWith("image/")) return mime;
  const ext = name.toLowerCase().split(".").pop();
  return ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
};

export async function convertFile(file: File): Promise<Converted> {
  const type = detectType(file.name, file.type);
  if (!type) throw new Error(`“${file.name}” is not a kind of file PRIME Reader can open. Try PDF, Word (.docx), HTML, text, Markdown or an image.`);
  const bytes = await file.arrayBuffer();
  const base = { name: file.name, sourceType: type };
  switch (type) {
    case "pdf":
      return { ...base, data: bytes };
    case "image":
      return { ...base, data: await imageToPdf(bytes, imageMime(file.name, file.type)) };
    case "markdown":
      return { ...base, data: await blocksToPdf(markdownToBlocks(await file.text())) };
    case "text":
      return { ...base, data: await blocksToPdf(textToBlocks(await file.text())) };
    case "html": {
      const { title, blocks } = htmlToBlocks(await file.text());
      return { ...base, data: await blocksToPdf(blocks, { title, subtitle: file.name }) };
    }
    case "docx": {
      const { default: mammoth } = await import("mammoth/mammoth.browser.js");
      const { value } = await mammoth.convertToHtml({ arrayBuffer: bytes });
      const { blocks } = htmlToBlocks(`<article>${value}</article>`);
      return { ...base, data: await blocksToPdf(blocks) };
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
 * Opens a web link. The page is fetched by PRIME Reader's own server (/api/fetch on this site), since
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

export async function convertUrl(input: string): Promise<Converted> {
  const url = normalizeUrl(input);
  let response: Response;
  try {
    response = await fetch(`api/fetch?url=${encodeURIComponent(url)}`, { headers: { "X-Prime-Reader": "1" } });
  } catch {
    throw new Error("You seem to be offline, so the link could not be opened.");
  }
  if (!response.ok) throw new Error(linkErrorMessage(response.status, await response.text().catch(() => "")));
  const declared = (response.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const finalUrl = response.headers.get("x-final-url") || url;
  const host = new URL(finalUrl).hostname.replace(/^www\./, "");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0) throw new Error("The link opened, but the page was empty.");
  const pathName = decodeURIComponent(new URL(finalUrl).pathname.split("/").filter(Boolean).pop() ?? "");
  const base = { sourceType: "web" as const, sourceUrl: finalUrl };
  const kind = sniffType(bytes, declared, pathName);
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  if (kind === "pdf") return { ...base, name: pathName || `${host}.pdf`, data };
  if (kind === "image") return { ...base, name: pathName || host, data: await imageToPdf(data, declared.startsWith("image/") ? declared : bytes[0] === 0xff ? "image/jpeg" : "image/png") };
  if (kind === "docx") {
    const converted = await convertFile(new File([data], pathName || `${host}.docx`, { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
    return { ...converted, ...base };
  }
  const text = new TextDecoder().decode(bytes);
  if (kind === "html") {
    const { title, blocks } = htmlToBlocks(text);
    if (blocks.length === 0) throw new Error("This page has no readable text (it may need JavaScript or a login).");
    return { ...base, name: title || host, data: await blocksToPdf(blocks, { title: title || host, subtitle: finalUrl }) };
  }
  const blocks = kind === "markdown" ? markdownToBlocks(text) : textToBlocks(text);
  return { ...base, name: pathName || host, data: await blocksToPdf(blocks, { title: pathName || host, subtitle: finalUrl }) };
}
