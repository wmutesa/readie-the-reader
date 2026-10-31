// PRIME Reader's data model. Every store is declared here, in one ordered list of versions, so the
// app's single database upgrades consistently. Append new versions at the end; never edit one that
// has shipped.
import type { AppId } from "@prime/core";
import { openDatabase, type Database, type Migration } from "./database";

/** The four highlight colors. They carry no meaning. */
export type HighlightColor = "yellow" | "blue" | "pink" | "green";

/** A PDF the Reader has imported. The bytes live in the app's own database. */
export interface ReaderFileRecord {
  id: string;
  name: string;
  data: ArrayBuffer;
  pageCount: number;
  lastPage: number;
  addedAt: number;
}

/**
 * A highlight on a PDF page. start/end are character offsets into the page's text (see
 * @prime/pdf textModel); quote, prefix and suffix let us find the text again if it moves.
 */
export interface HighlightRecord {
  id: string;
  fileId: string;
  page: number;
  start: number;
  end: number;
  color: HighlightColor;
  quote: string;
  prefix: string;
  suffix: string;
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

/** Tables left over from the WRIDER suite. PRIME Reader never uses them; version 3 deletes them. */
interface RemovedRecord {
  [field: string]: unknown;
}

export interface PrimeSchema {
  readerFiles: ReaderFileRecord;
  highlights: HighlightRecord;
  readerNotes: NoteRecord;
  summaries: SummaryRecord;
  discussions: RemovedRecord;
  boardItems: RemovedRecord;
  classmateMemory: RemovedRecord;
}

export const PRIME_MIGRATIONS: readonly Migration<PrimeSchema>[] = [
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
];

export function openPrimeDatabase(appId: AppId): Database<PrimeSchema> {
  return openDatabase<PrimeSchema>({ appId, migrations: PRIME_MIGRATIONS });
}
