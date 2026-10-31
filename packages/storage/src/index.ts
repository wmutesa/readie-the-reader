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
  type BoardItemRecord,
  type ClassmateMemoryRecord,
  type DiscussionRecord,
  type HighlightColor,
  type HighlightRecord,
  type ReaderFileRecord,
  type PrimeSchema,
} from "./schema";
