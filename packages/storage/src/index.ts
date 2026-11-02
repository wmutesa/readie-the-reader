export const PACKAGE_NAME = "@readie/storage";

export {
  databaseName,
  deleteDatabase,
  openDatabase,
  type Collection,
  type Database,
  type Migration,
  type StoreSpec,
  type UpgradeContext,
} from "./database";

export {
  READIE_MIGRATIONS,
  openReadieDatabase,
  type ColorTone,
  type DrawingRecord,
  type DrawingTool,
  type HighlightColor,
  type HighlightRecord,
  type MarkupStyle,
  type NoteKind,
  type NotebookRecord,
  type NoteRecord,
  type ReadieSchema,
  type ReaderFileRecord,
  type ReplyRecord,
  type SummaryRecord,
  type SummaryScope,
} from "./schema";
