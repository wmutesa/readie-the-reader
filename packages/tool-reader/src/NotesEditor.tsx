import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { Bold, Eraser, Heading, Highlighter, Type, IndentDecrease, IndentIncrease, Italic, List, ListOrdered, Minus, Redo2, SquareDashed, Strikethrough, Underline, Undo2 } from "lucide-react";
import { createPortal } from "react-dom";
import type { ColorTone, HighlightColor } from "@readie/storage";
import { usePopover } from "./popover";
import { findMatches } from "./search";
import type { Tool } from "./tools";
import { fillColor, HIGHLIGHT_COLOR_NAMES, HIGHLIGHT_COLORS, INK_COLORS, STRONG_COLORS } from "./colors";

/** The two highlight colours on the palette (each in a light and a solid tone). */
const NOTE_COLORS = ["yellow", "green"] as const;
import { notesToHtml, safeNoteHtml } from "./notesDoc";

export interface QuoteRequest {
  quotes: { quote: string; page: number }[];
  /** Changes for every new request, so the same passage can be quoted twice. */
  at: number;
}

export interface NotesEditorHandle {
  hasSelection(): boolean;
  find(query: string, index: number): number;
  markup(tool: Tool, color: HighlightColor, tone: ColorTone): void;
}

export interface NotesEditorProps {
  formatHost: HTMLElement | null;
  editorRef: Ref<NotesEditorHandle>;
  onFocus(): void;
  /** The stored notes: HTML from this editor, or plain text from earlier versions. */
  value: string;
  ready: boolean;
  onChange(html: string): void;
  quoteRequest: QuoteRequest | null;
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

interface NoteSnapshot {
  html: string;
  caret?: { path: number[]; offset: number };
}

function snapshot(editor: HTMLElement, html: string): NoteSnapshot {
  const selection = window.getSelection();
  let node = selection?.focusNode;
  if (!selection || !node || !editor.contains(node)) return { html };
  const path: number[] = [];
  while (node !== editor && node.parentNode) {
    const parent: ParentNode = node.parentNode;
    path.unshift(Array.from(parent.childNodes).indexOf(node as ChildNode));
    node = parent;
  }
  return { html, caret: { path, offset: selection.focusOffset } };
}

function restoreCaret(editor: HTMLElement, caret: NoteSnapshot["caret"]) {
  let node: Node | undefined = editor;
  for (const index of caret?.path ?? []) node = node?.childNodes[index];
  const selection = window.getSelection();
  if (caret && node) {
    const length = node.nodeType === Node.TEXT_NODE ? (node.textContent ?? "").length : node.childNodes.length;
    selection?.collapse(node, Math.min(caret.offset, length));
  } else {
    selection?.selectAllChildren(editor);
    selection?.collapseToEnd();
  }
}

/** Runs a formatting command on the selection (the browser's built-in rich-text commands). */
function command(name: string, value?: string) {
  document.execCommand(name, false, value);
}

/** True when a CSS colour (as the browser stores it) is the same as a hex colour. */
function sameColor(css: string, hex: string): boolean {
  const probe = document.createElement("span");
  probe.style.backgroundColor = hex;
  return probe.style.backgroundColor === css;
}

function clearHighlight(span: HTMLElement) {
  span.style.removeProperty("background-color");
  if (span.style.length) return;
  span.removeAttribute("style");
  if (span.attributes.length) return;
  const selection = window.getSelection();
  const anchor = selection?.anchorNode;
  const focus = selection?.focusNode;
  const anchorOffset = selection?.anchorOffset ?? 0;
  const focusOffset = selection?.focusOffset ?? 0;
  span.replaceWith(...span.childNodes);
  if (anchor?.isConnected && focus?.isConnected) {
    selection?.setBaseAndExtent(anchor, anchorOffset, focus, focusOffset);
  }
}

/**
 * Highlights the selection in a colour, as CSS so the colour is kept when the notes are saved. If the text
 * already has that colour, the highlight is taken off instead: pressing the same colour again removes it.
 */
function toggleHighlight(color?: string) {
  const selection = window.getSelection();
  const anchor = selection?.anchorNode;
  const element = anchor ? (anchor instanceof Element ? anchor : anchor.parentElement) : null;
  const editor = element?.closest<HTMLElement>(".rd-notes-page");
  if (!editor) return;
  const focus = selection?.focusNode;
  const focusElement = focus instanceof Element ? focus : focus?.parentElement;
  // WebKit may anchor at the end of the text preceding a formatted span.
  const marked = element?.closest<HTMLElement>("span[style*='background']")
    ?? focusElement?.closest<HTMLElement>("span[style*='background']")
    ?? null;
  if (marked && selection && selection.isCollapsed) {
    // Only the cursor is inside a highlight: select the whole highlight, so the colour acts on it.
    const range = document.createRange();
    range.selectNodeContents(marked);
    selection.removeAllRanges();
    selection.addRange(range);
  }
  // The same colour as the highlight already there takes it off; another colour switches it.
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  const already = !color || (!!marked && !!range
    && sameColor(marked.style.backgroundColor, color)
    && (range.toString() === marked.textContent
      || (marked.contains(range.startContainer) && marked.contains(range.endContainer))));
  document.execCommand("styleWithCSS", false, "true");
  if (already && marked && editor.contains(marked) && selection?.toString() === marked.textContent) {
    clearHighlight(marked);
    return;
  }
  document.execCommand("hiliteColor", false, already ? "transparent" : color);
  // Some engines leave explicit transparent styles behind after clearing a partial highlight.
  for (const span of editor.querySelectorAll<HTMLElement>("span[style*='background']")) {
    if (span.style.backgroundColor === "transparent" || span.style.backgroundColor === "rgba(0, 0, 0, 0)") {
      clearHighlight(span);
    }
  }
}

/**
 * The notes page: a light document editor (bold, italic, headings, bullets, numbering, boxes, dividers)
 * on a white paper page. It saves as you type. "Note" in the reader quotes a passage where you were writing.
 */
export function NotesEditor({ value, ready, onChange, quoteRequest, formatHost, editorRef, onFocus }: NotesEditorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [moreColors, setMoreColors] = useState(false);
  const { open: formattingOpen, setOpen: setFormattingOpen, ref: formattingRef } = usePopover();
  const [formatGroup, setFormatGroup] = useState<"text" | "highlight" | "paragraph" | "all">("text");
  // The last HTML this editor produced: the page is only re-filled when the notes change from outside.
  const emitted = useRef<string | null>(null);
  // Where the caret was, so a quoted passage lands where the reader was writing.
  const saved = useRef<Range | null>(null);
  const applied = useRef<number | null>(null);
  const moveFocus = useRef(false);
  const undo = useRef<NoteSnapshot[]>([]);
  const redo = useRef<NoteSnapshot[]>([]);
  const current = useRef<NoteSnapshot>({ html: "" });
  const typing = useRef<{ type: string; at: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !ready || value === emitted.current) return;
    saved.current = null;
    el.innerHTML = notesToHtml(value);
    undo.current = [];
    redo.current = [];
    current.current = { html: el.innerHTML };
    typing.current = null;
    emitted.current = value;
  }, [value, ready]);

  useEffect(() => {
    const remember = () => {
      const sel = window.getSelection();
      const el = ref.current;
      if (sel && sel.rangeCount && el && el.contains(sel.anchorNode) && el.contains(sel.focusNode)) saved.current = sel.getRangeAt(0).cloneRange();
    };
    document.addEventListener("selectionchange", remember);
    return () => document.removeEventListener("selectionchange", remember);
  }, []);

  /**
   * Keeps the page a flat list of blocks: bare text typed into the empty page goes into a paragraph, and a
   * list, box or heading the browser nested inside a paragraph is lifted out beside it. The caret stays put.
   */
  function normalize() {
    const el = ref.current;
    if (!el) return;
    const sel = window.getSelection();
    const anchor = sel && el.contains(sel.anchorNode) ? sel.anchorNode : null;
    const offset = sel?.anchorOffset ?? 0;
    let changed = false;
    const BLOCK = ["UL", "OL", "BLOCKQUOTE", "H3", "HR", "P", "DIV"];
    // 1. Loose inline nodes at the top level → paragraphs.
    let para: HTMLParagraphElement | null = null;
    for (const n of Array.from(el.childNodes)) {
      const inline = n.nodeType === Node.TEXT_NODE ? (n.textContent ?? "") !== "" : n instanceof HTMLElement && !BLOCK.includes(n.tagName);
      if (!inline) {
        para = null;
        continue;
      }
      if (!para) {
        para = document.createElement("p");
        el.insertBefore(para, n);
      }
      para.append(n);
      changed = true;
    }
    // 2. Blocks nested inside a paragraph → split the paragraph around them.
    for (const block of Array.from(el.children)) {
      if (!["P", "DIV"].includes(block.tagName)) continue;
      if (!Array.from(block.children).some((c) => BLOCK.includes(c.tagName))) continue;
      changed = true;
      let run: HTMLParagraphElement | null = null;
      for (const child of Array.from(block.childNodes)) {
        if (child instanceof HTMLElement && BLOCK.includes(child.tagName)) {
          block.before(child);
          run = null;
        } else if (child.nodeName === "BR" && !run) {
          child.remove();
        } else {
          if (!run) {
            run = document.createElement("p");
            block.before(run);
          }
          run.append(child);
        }
      }
      block.remove();
    }
    if (changed && anchor && el.contains(anchor) && sel) {
      const r = document.createRange();
      r.setStart(anchor, Math.min(offset, anchor.nodeType === Node.TEXT_NODE ? (anchor.textContent ?? "").length : anchor.childNodes.length));
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    }
  }

  function emit(inputType?: string) {
    const el = ref.current;
    if (!el) return;
    normalize();
    const html = el.textContent?.trim() || el.querySelector("hr, li") ? el.innerHTML : "";
    if (html === current.current.html) return;
    const at = Date.now();
    if (!inputType || typing.current?.type !== inputType || at - typing.current.at > 700) {
      undo.current.push(current.current);
      if (undo.current.length > 40) undo.current.shift();
    }
    typing.current = inputType ? { type: inputType, at } : null;
    redo.current = [];
    current.current = snapshot(el, html);
    emitted.current = html;
    onChange(html);
  }

  function moveHistory(direction: "undo" | "redo") {
    const el = ref.current;
    if (!el || !ready) return;
    const from = direction === "undo" ? undo.current : redo.current;
    const to = direction === "undo" ? redo.current : undo.current;
    const next = from.pop();
    if (!next) return;
    to.push(current.current);
    typing.current = null;
    saved.current = null;
    current.current = next;
    emitted.current = next.html;
    el.innerHTML = next.html;
    el.focus();
    restoreCaret(el, next.caret);
    onChange(next.html);
  }

  // Quote passages from the page where the caret was (or at the end), then put the caret on a fresh line.
  useEffect(() => {
    const el = ref.current;
    if (!el || !ready || !quoteRequest || applied.current === quoteRequest.at) return;
    applied.current = quoteRequest.at;
    el.focus();
    let block: Element | null = null;
    const range = saved.current;
    if (range && el.contains(range.startContainer)) {
      let node: Node | null = range.startContainer;
      while (node && node.parentNode !== el) node = node.parentNode;
      block = node instanceof Element ? node : null;
    }
    let after: Element | null = block;
    for (const q of quoteRequest.quotes) {
      const p = document.createElement("p");
      p.className = "nq";
      p.textContent = `“${q.quote.replace(/\s+/g, " ").trim()}” (p. ${q.page})`;
      if (after && after.textContent?.trim() === "" && after.tagName === "P") {
        after.replaceWith(p);
      } else if (after) after.after(p);
      else el.append(p);
      after = p;
    }
    const line = document.createElement("p");
    line.append(document.createElement("br"));
    if (after) after.after(line);
    else el.append(line);
    const caret = document.createRange();
    caret.setStart(line, 0);
    caret.collapse(true);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(caret);
    line.scrollIntoView({ block: "nearest" });
    emit();
    // emit is stable enough here: it reads only refs and onChange
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteRequest, ready]);

  /** Markdown-style shortcuts at the start of a line: "- " bullets, "1. " numbering, "> " box, "# " heading. */
  function shortcuts() {
    const sel = window.getSelection();
    if (!sel || !sel.isCollapsed || !sel.anchorNode) return;
    const node = sel.anchorNode;
    const text = node.textContent ?? "";
    if (node.nodeType !== Node.TEXT_NODE || sel.anchorOffset > 3) return;
    let block: Node | null = node;
    while (block && block.parentNode !== ref.current) block = block.parentNode;
    if (!(block instanceof HTMLElement) || !["P", "DIV"].includes(block.tagName) || block.firstChild !== node) return;
    const rules: [RegExp, () => void][] = [
      [/^[-*•]\u00a0?\s$|^[-*•] $/, () => command("insertUnorderedList")],
      [/^1[.)]\s$|^1[.)]\u00a0$/, () => command("insertOrderedList")],
      [/^>\s$|^>\u00a0$/, () => command("formatBlock", "blockquote")],
      [/^#\s$|^#\u00a0$/, () => command("formatBlock", "h3")],
    ];
    const head = text.slice(0, sel.anchorOffset);
    for (const [pattern, run] of rules) {
      if (!pattern.test(head)) continue;
      // Delete the typed marker through the editor (so the caret stays in this line), then format the line.
      const r = document.createRange();
      r.setStart(node, 0);
      r.setEnd(node, sel.anchorOffset);
      sel.removeAllRanges();
      sel.addRange(r);
      command("delete");
      run();
      return;
    }
  }

  function applyFormatting(run: () => void) {
    const el = ref.current;
    if (!el || !ready) return;
    const selection = window.getSelection();
    const range = saved.current;
    const inside = el.contains(selection?.anchorNode ?? null) && el.contains(selection?.focusNode ?? null);
    el.focus();
    if (!inside && range && el.contains(range.startContainer) && el.contains(range.endContainer)) {
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    run();
    emit();
  }

  useEffect(() => () => { globalThis.CSS?.highlights?.delete("readie-notes-find"); }, []);

  useImperativeHandle(editorRef, () => ({
    hasSelection() {
      const el = ref.current;
      const selection = window.getSelection();
      const range = selection?.rangeCount && el?.contains(selection.anchorNode) && el.contains(selection.focusNode)
        ? selection.getRangeAt(0)
        : saved.current;
      return !!(el && range && !range.collapsed && el.contains(range.startContainer) && el.contains(range.endContainer));
    },
    find(query, index) {
      const el = ref.current;
      if (!el) return 0;
      const registry = globalThis.CSS?.highlights;
      registry?.delete("readie-notes-find");
      if (!query.trim()) return 0;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nodes: { node: Node; start: number; end: number }[] = [];
      let text = "";
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const start = text.length;
        text += node.textContent ?? "";
        nodes.push({ node, start, end: text.length });
      }
      const matches = findMatches([text], query);
      const match = matches[index];
      if (match) {
        const start = nodes.find((entry) => entry.end > match.start);
        const end = nodes.find((entry) => entry.end >= match.end);
        if (start && end) {
          const range = document.createRange();
          range.setStart(start.node, match.start - start.start);
          range.setEnd(end.node, match.end - end.start);
          if (registry && typeof Highlight !== "undefined") registry.set("readie-notes-find", new Highlight(range));
          start.node.parentElement?.scrollIntoView({ block: "nearest" });
        }
      }
      return matches.length;
    },
    markup(tool, color, tone) {
      applyFormatting(() => {
        if (tool === "highlight" || tool === "marker") toggleHighlight(fillColor(color, tone));
        if (tool === "underline") command("underline");
        if (tool === "strike") command("strikeThrough");
        if (tool === "pen") command("foreColor", INK_COLORS[color]);
        if (tool === "eraser") toggleHighlight();
      });
    },
  }));

  const tool = (label: string, icon: ReactNode, run: () => void, keys?: string) => (
    <button
      key={label}
      type="button"
      className="rd-icon rd-notes-tool"
      aria-label={label}
      title={keys ? `${label} (${keys})` : label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => applyFormatting(run)}
    >
      {icon}
    </button>
  );

  const groupButton = (group: typeof formatGroup, label: string, icon: ReactNode) => (
    <button type="button" className={`rd-icon rd-notes-group-button rd-notes-group--${group}`}
      aria-label={label} title={label} aria-expanded={formattingOpen && formatGroup === group}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        setFormattingOpen(!formattingOpen || formatGroup !== group);
        setFormatGroup(group);
      }}>
      <span aria-hidden="true">{icon}</span>
    </button>
  );

  const formatting = (
    <div className="rd-notes-toolbar rd-popover-anchor" role="toolbar" aria-label="Formatting" ref={formattingRef}>
      <div className="rd-segmented rd-notes-group-buttons">
        {groupButton("text", "Notes text formatting", <Type size={16} />)}
        {groupButton("highlight", "Notes highlights", <Highlighter size={16} />)}
        {groupButton("paragraph", "Notes paragraph formatting", <List size={16} />)}
        {groupButton("all", "Notes formatting", <Type size={16} />)}
      </div>
      {formattingOpen && (
        <div className="rd-popover rd-notes-format-pop" role="group" aria-label="Note formatting controls">
          {(formatGroup === "text" || formatGroup === "all") && <div className="rd-note-format-group" role="group" aria-label="Text">
              <button type="button" className="rd-icon rd-notes-tool" aria-label="Undo" title="Undo (Ctrl/⌘Z)" onMouseDown={(e) => e.preventDefault()} onClick={() => moveHistory("undo")}>
                <Undo2 size={15} aria-hidden="true" />
              </button>
              <button type="button" className="rd-icon rd-notes-tool" aria-label="Redo" title="Redo (Ctrl/⌘Shift+Z)" onMouseDown={(e) => e.preventDefault()} onClick={() => moveHistory("redo")}>
                <Redo2 size={15} aria-hidden="true" />
              </button>
              {tool("Bold", <Bold size={15} aria-hidden="true" />, () => command("bold"), "⌘B")}
              {tool("Italic", <Italic size={15} aria-hidden="true" />, () => command("italic"), "⌘I")}
              {tool("Underline", <Underline size={15} aria-hidden="true" />, () => command("underline"), "Ctrl/⌘U")}
              {tool("Strikethrough", <Strikethrough size={15} aria-hidden="true" />, () => command("strikeThrough"))}
          </div>}
          {(formatGroup === "highlight" || formatGroup === "all") && <div className="rd-note-format-group" role="group" aria-label="Highlight colors">
              {(moreColors ? HIGHLIGHT_COLOR_NAMES : NOTE_COLORS).flatMap((color) =>
                (["light", "solid"] as const).map((tone) => {
                  const fill = tone === "light" ? HIGHLIGHT_COLORS[color] : STRONG_COLORS[color];
                  return (
                    <button
                      key={`${tone}-${color}`}
                      type="button"
                      className="rd-icon rd-notes-tool"
                      aria-label={`Highlight in notes: ${tone} ${color}`}
                      title={`${tone === "light" ? "Light" : "Solid"} ${color}: highlight, change colour, or press the same colour again to remove`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyFormatting(() => toggleHighlight(fill))}
                    >
                      <span className="rd-notes-swatch" style={{ background: fill }} aria-hidden="true" />
                    </button>
                  );
                }),
              )}
              {tool("Clear note highlight", <Eraser size={15} aria-hidden="true" />, () => toggleHighlight())}
              <button type="button" aria-expanded={moreColors} onMouseDown={(e) => e.preventDefault()} onClick={() => setMoreColors((open) => !open)}>
                {moreColors ? "Hide highlight palette" : "Highlight palette"}
              </button>
          </div>}
          {(formatGroup === "paragraph" || formatGroup === "all") && <div className="rd-note-format-group" role="group" aria-label="Paragraph">
              {tool("Heading", <Heading size={15} aria-hidden="true" />, () => command("formatBlock", "h3"), "# then space")}
              {tool("Bullets", <List size={15} aria-hidden="true" />, () => command("insertUnorderedList"), "- then space")}
              {tool("Numbering", <ListOrdered size={15} aria-hidden="true" />, () => command("insertOrderedList"), "1. then space")}
              {tool("Decrease indent", <IndentDecrease size={15} aria-hidden="true" />, () => command("outdent"), "Shift+Tab")}
              {tool("Increase indent", <IndentIncrease size={15} aria-hidden="true" />, () => command("indent"), "Tab")}
              {tool("Box", <SquareDashed size={15} aria-hidden="true" />, () => command("formatBlock", "blockquote"), "> then space")}
              {tool("Divider", <Minus size={15} aria-hidden="true" />, () => command("insertHorizontalRule"))}
          </div>}
        </div>
      )}
    </div>
  );

  return (
    <div className="rd-notes-editor">
      {formatHost && createPortal(formatting, formatHost)}
      <div className="rd-notes-paper">
        <div
          ref={ref}
          className="rd-notes-page"
          role="textbox"
          aria-multiline="true"
          aria-label="Your notes"
          aria-description="Tab and Shift+Tab change indentation. Press Escape, then Tab to move focus."
          contentEditable={ready}
          suppressContentEditableWarning
          spellCheck
          data-placeholder={"Write your thoughts as you read…\nSelect text in the document and choose Note to quote it here."}
          onFocus={() => {
            onFocus();
            document.execCommand("defaultParagraphSeparator", false, "p");
          }}
          onPointerDown={() => { typing.current = null; }}
          onBlur={() => {
            moveFocus.current = false;
            typing.current = null;
          }}
          onInput={(e) => {
            const { inputType, isComposing } = e.nativeEvent as InputEvent;
            if (!isComposing) shortcuts();
            const canGroup = ["insertText", "insertCompositionText", "deleteContentBackward", "deleteContentForward"].includes(inputType);
            emit(canGroup ? inputType : undefined);
          }}
          onPaste={(e) => {
            e.preventDefault();
            typing.current = null;
            const rich = e.clipboardData.getData("text/html");
            const text = e.clipboardData.getData("text/plain");
            const html = (rich && safeNoteHtml(rich)) || escapeHtml(text).replace(/\r\n?|\n/g, "<br>");
            if (!html) return;
            command("insertHTML", html);
            emit();
          }}
          onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
            if (e.nativeEvent.isComposing) return;
            const selection = window.getSelection();
            if ((e.ctrlKey || e.metaKey) && !e.altKey) {
              const key = e.key.toLowerCase();
              if (key === "z" || key === "y") {
                e.preventDefault();
                moveHistory(key === "y" || e.shiftKey ? "redo" : "undo");
                return;
              }
              if (key === "a") {
                e.preventDefault();
                selection?.selectAllChildren(e.currentTarget);
                return;
              }
            }
            if (e.key === "Escape") {
              moveFocus.current = true;
              return;
            }
            if (/^(Arrow|Page)/.test(e.key) || e.key === "Home" || e.key === "End") typing.current = null;
            const allowFocus = moveFocus.current;
            moveFocus.current = false;
            if (e.key === "Enter" && !e.shiftKey && selection?.isCollapsed) {
              // Enter on an empty bullet ends the list (like a document editor), instead of adding empty bullets.
              const node = selection.anchorNode;
              const li = (node instanceof Element ? node : node?.parentElement)?.closest("li");
              const box = (node instanceof Element ? node : node?.parentElement)?.closest("blockquote");
              if (li && ref.current?.contains(li) && (li.textContent ?? "").trim() === "" && !li.querySelector("li")) {
                e.preventDefault();
                command(li.parentElement?.tagName === "OL" ? "insertOrderedList" : "insertUnorderedList");
                emit();
              } else if (box && ref.current?.contains(box) && !li && (box.textContent ?? "").trim() === "") {
                // Enter on an empty line in a box leaves the box.
                e.preventDefault();
                command("formatBlock", "p");
                emit();
              }
            } else if (e.key === "Tab" && !allowFocus && !e.ctrlKey && !e.metaKey && !e.altKey) {
              e.preventDefault();
              command(e.shiftKey ? "outdent" : "indent");
              emit();
            }
          }}
        />
      </div>
    </div>
  );
}
