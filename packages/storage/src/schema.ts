// Readie's data model. Every store is declared here, in one ordered list of versions, so the
// app's single database upgrades consistently. Append new versions at the end; never edit one that
// has shipped.
import type { AppId } from "@readie/core";
import { openDatabase, type Database, type Migration } from "./database";

/** The markup colors. They carry no meaning. (The first four are the original highlight colors.) */
export type HighlightColor = "yellow" | "orange" | "red" | "pink" | "purple" | "blue" | "teal" | "green" | "gray" | "black" | "white";

/** Light (pastel) or strong (saturated) fill for highlights and marker strokes. Lines and pen ink are always strong. */
export type ColorTone = "light" | "strong";

/** How marked text looks: a highlight behind it, a line under it, or a line through it. */
export type MarkupStyle = "highlight" | "underline" | "strike";

/** A PDF the Reader has imported. The bytes live in the app's own database. */
export interface ReaderFileRecord {
  id: string;
  name: string;
  /** Always a PDF: other documents are converted when they are imported. */
  data: ArrayBuffer;
  /** What it was before conversion (missing means a PDF), and where a web page came from. */
  sourceType?: "pdf" | "image" | "text" | "markdown" | "html" | "docx" | "web";
  sourceUrl?: string;
  /** The address entered before any redirects. */
  requestedUrl?: string;
  pageCount: number;
  lastPage: number;
  addedAt: number;
}

/**
 * A highlight on a PDF page. start/end are character offsets into the page's text (see
 * @readie/pdf textModel); quote, prefix and suffix let us find the text again if it moves.
 */
export interface HighlightRecord {
  id: string;
  fileId: string;
  page: number;
  start: number;
  end: number;
  color: HighlightColor;
  /** Missing on records saved before underline and strike-through existed: those are highlights. */
  style?: MarkupStyle;
  /** Missing means light. */
  tone?: ColorTone;
  quote: string;
  prefix: string;
  suffix: string;
  createdAt: number;
}

/** Pen draws thin ink on top of the page; marker draws a broad translucent stroke under the ink. */
export type DrawingTool = "pen" | "marker";

/** A freehand stroke. Points are in PDF points from the page's top-left, so they stay put at any zoom. */
export interface DrawingRecord {
  id: string;
  fileId: string;
  page: number;
  tool: DrawingTool;
  color: HighlightColor;
  /** Missing means light. */
  tone?: ColorTone;
  /** Line width in PDF points. */
  width: number;
  points: [number, number][];
  createdAt: number;
}

export interface ReplyRecord {
  id: string;
  text: string;
  createdAt: number;
}

/** A note goes to the sidebar; a comment stays in the margin next to its line, with replies. */
export type NoteKind = "note" | "comment";

/**
 * A note or comment. When it is attached to text, start/end/quote/prefix/suffix work like a
 * highlight's. A page note (the "+" button) has no text: start = end = 0, quote = "", line = 0.
 */
export interface NoteRecord {
  id: string;
  fileId: string;
  page: number;
  kind: NoteKind;
  text: string;
  start: number;
  end: number;
  quote: string;
  prefix: string;
  suffix: string;
  /** 1-based line on the page, for labels like "p.4 · l.9". 0 for a page note. */
  line: number;
  resolved: boolean;
  replies: ReplyRecord[];
  createdAt: number;
  updatedAt: number;
}

export type SummaryScope = "page" | "range" | "all";

/** A summary the reader writes in their own words, for one page, a page range or the whole file. */
export interface SummaryRecord {
  /** `${fileId}:${scope}:${fromPage}-${toPage}`, so each scope keeps one draft. */
  id: string;
  fileId: string;
  scope: SummaryScope;
  fromPage: number;
  toPage: number;
  text: string;
  updatedAt: number;
}

/** The reader's notes for one file: one free-form document, written like a page of thoughts. */
/** One per file whose marks inside the PDF (highlights, ink) were turned into Readie marks, so it happens once. */
export interface MarkImportRecord {
  fileId: string;
  importedAt: number;
}

export interface NotebookRecord {
  /** The file's id: one notebook per file. */
  id: string;
  fileId: string;
  text: string;
  updatedAt: number;
}

/** Tables left over from the WRIDER suite. Readie never uses them; version 3 deletes them. */
interface RemovedRecord {
  [field: string]: unknown;
}

export type LibraryFileInfo = Pick<ReaderFileRecord, "id" | "name" | "addedAt" | "sourceType" | "pageCount" | "sourceUrl" | "requestedUrl">;

function legacyFileInfo({ id, name, addedAt, sourceType, pageCount }: ReaderFileRecord): LibraryFileInfo {
  return { id, name, addedAt, sourceType, pageCount };
}

export function libraryFileInfo(file: ReaderFileRecord): LibraryFileInfo {
  return {
    ...legacyFileInfo(file),
    ...(file.sourceUrl ? { sourceUrl: file.sourceUrl } : {}),
    ...(file.requestedUrl ? { requestedUrl: file.requestedUrl } : {}),
  };
}

export const READING_STATUSES = ["To read", "Reading", "Reviewed", "Archived"] as const;
export const READING_PRIORITIES = ["Normal", "High", "Urgent"] as const;
export const CONNECTION_COLORS = ["amber", "teal", "violet", "slate"] as const;
export const CONNECTION_TYPES = ["Related", "Supports", "Contradicts", "Follow up"] as const;

export interface ResearchPassage {
  id: string;
  page: number;
  start: number;
  end: number;
  quote: string;
  prefix: string;
  suffix: string;
}

export interface ResearchRecord {
  id: string;
  fileId: string;
  status: (typeof READING_STATUSES)[number];
  priority: (typeof READING_PRIORITIES)[number];
  reviewDate: string;
  tags: string[];
  resources: string[];
  passages: ResearchPassage[];
  connections: {
    id: string;
    from: string;
    to: string;
    relation: (typeof CONNECTION_TYPES)[number];
    color: (typeof CONNECTION_COLORS)[number];
    marker: string;
    dashed: boolean;
  }[];
  activity: { id: string; at: number; text: string; kind: "change" | "note" }[];
}

export interface ReadieSchema {
  research: ResearchRecord;
  fileInfo: LibraryFileInfo;
  readerFiles: ReaderFileRecord;
  highlights: HighlightRecord;
  readerNotes: NoteRecord;
  summaries: SummaryRecord;
  drawings: DrawingRecord;
  notebooks: NotebookRecord;
  markImports: MarkImportRecord;
  discussions: RemovedRecord;
  boardItems: RemovedRecord;
  classmateMemory: RemovedRecord;
}

export const READIE_MIGRATIONS: readonly Migration<ReadieSchema>[] = [
  {
    version: 1,
    stores: {
      discussions: { key: "id", indexes: ["startedAt"] },
      boardItems: { key: "id", indexes: ["boardId"] },
      classmateMemory: { key: "classmateId" },
    },
  },
  {
    version: 2,
    stores: {
      readerFiles: { key: "id", indexes: ["addedAt"] },
      highlights: { key: "id", indexes: ["fileId", "page"] },
    },
  },
  {
    version: 3,
    stores: {
      readerNotes: { key: "id", indexes: ["fileId", "page"] },
      summaries: { key: "id", indexes: ["fileId"] },
      discussions: null,
      boardItems: null,
      classmateMemory: null,
    },
  },
  {
    version: 4,
    stores: {
      drawings: { key: "id", indexes: ["fileId", "page"] },
    },
  },
  {
    version: 5,
    stores: {
      notebooks: { key: "id", indexes: ["fileId"] },
    },
  },
  {
    version: 6,
    stores: {
      markImports: { key: "fileId" },
    },
  },
  {
    version: 7,
    stores: { fileInfo: { key: "id" } },
    upgrade: (ctx) => ctx.copyMapped("readerFiles", "fileInfo", legacyFileInfo),
  },
  {
    version: 8,
    stores: { fileInfo: { key: "id", indexes: ["sourceUrl", "requestedUrl"] } },
    upgrade: (ctx) => ctx.copyMapped("readerFiles", "fileInfo", libraryFileInfo),
  },
  { version: 9, stores: { research: { key: "id" } } },
];

export function openReadieDatabase(appId: AppId): Database<ReadieSchema> {
  return openDatabase<ReadieSchema>({ appId, migrations: READIE_MIGRATIONS });
}


function storageUnavailable(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== "object" || depth > 3) return false;
  const { name, inner, cause } = error as { name?: string; inner?: unknown; cause?: unknown };
  return name === "MissingAPIError" || name === "SecurityError" || name === "InvalidStateError"
    || storageUnavailable(inner ?? cause, depth + 1);
}

/** Keep IndexedDB semantics for the web reader when native storage is unavailable. */
export async function openWebLibrary(appId: AppId): Promise<{ db: Database<ReadieSchema>; temporary: boolean }> {
  let db: Database<ReadieSchema> | undefined;
  try {
    // Test the standard API explicitly. WebKit can expose a prefixed alias independently.
    const indexedDB = globalThis.indexedDB;
    if (typeof indexedDB?.open === "function") {
      db = openDatabase<ReadieSchema>({
        appId,
        migrations: READIE_MIGRATIONS,
        backend: { indexedDB, IDBKeyRange: globalThis.IDBKeyRange },
      });
      await db.collection("fileInfo").count();
      return { db, temporary: false };
    }
  } catch (error) {
    if (!storageUnavailable(error)) {
      // Keep normal migration and data errors visible through the reader's existing error handling.
      if (db) return { db, temporary: false };
      throw error;
    }
    db?.close();
  }

  // Supply a private, tab-local backend. Never replace the browser globals or write it to disk.
  const { IDBFactory, IDBKeyRange } = await import("fake-indexeddb");
  return {
    db: openDatabase<ReadieSchema>({
      appId,
      migrations: READIE_MIGRATIONS,
      backend: { indexedDB: new IDBFactory(), IDBKeyRange },
    }),
    temporary: true,
  };
}
