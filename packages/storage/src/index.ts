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
  libraryFileInfo,
  type LibraryFileInfo,
  openReadieDatabase,
  openWebLibrary,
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

export { deleteLibraryFile, putLibraryFile, updateLastPage, LIBRARY_STORES } from "./library";
export { exportLibrary, restoreLibrary } from "./backup";
