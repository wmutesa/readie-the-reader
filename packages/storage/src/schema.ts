// WRIDER's shared data model (docs/ARCHITECTURE.md → Data model). Every tool's stores are declared
// here, in one ordered list of versions, so the suite's single database upgrades consistently.
import type { AppId } from "@wrider/core";
import { openDatabase, type Database, type Migration } from "./database";

/** A study-group session (M2). Tool-specific fields are kept as-is. */
export interface DiscussionRecord {
  id: string;
  topic: string;
  startedAt: number;
  endedAt: number | null;
  [field: string]: unknown;
}

/** One item on a board (shared board in M2, full Board in M6). */
export interface BoardItemRecord {
  id: string;
  boardId: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  data: unknown;
}

/** What a classmate remembers about past sessions; the classmate decides whether to use it. */
export interface ClassmateMemoryRecord {
  classmateId: string;
  summary: string;
  updatedAt: number;
}

/** The four highlight colors. They carry no meaning (docs/PRODUCT.md, Reader). */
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
 * @wrider/pdf textModel); quote, prefix and suffix let us find the text again if it moves.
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

export interface WriderSchema {
  discussions: DiscussionRecord;
  boardItems: BoardItemRecord;
  classmateMemory: ClassmateMemoryRecord;
  readerFiles: ReaderFileRecord;
  highlights: HighlightRecord;
}

/** Append new versions at the end; never edit a version that has shipped. */
export const WRIDER_MIGRATIONS: readonly Migration<WriderSchema>[] = [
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
];

export function openWriderDatabase(appId: AppId): Database<WriderSchema> {
  return openDatabase<WriderSchema>({ appId, migrations: WRIDER_MIGRATIONS });
}
