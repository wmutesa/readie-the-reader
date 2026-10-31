export const PACKAGE_NAME = "@wrider/storage";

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
  WRIDER_MIGRATIONS,
  openWriderDatabase,
  type BoardItemRecord,
  type ClassmateMemoryRecord,
  type DiscussionRecord,
  type HighlightColor,
  type HighlightRecord,
  type ReaderFileRecord,
  type WriderSchema,
} from "./schema";
