export const PACKAGE_NAME = "@prime/storage";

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
  PRIME_MIGRATIONS,
  openPrimeDatabase,
  type HighlightColor,
  type HighlightRecord,
  type NoteKind,
  type NoteRecord,
  type PrimeSchema,
  type ReaderFileRecord,
  type ReplyRecord,
  type SummaryRecord,
  type SummaryScope,
} from "./schema";
