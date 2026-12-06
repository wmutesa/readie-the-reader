import Dexie, { type DexieOptions, type IndexableType, type Table } from "dexie";
import type { AppId } from "@readie/core";

/** Each app keeps its data in its own IndexedDB database, e.g. "readie-reader". */
export function databaseName(appId: AppId): string {
  return `readie-${appId}`;
}

/** A store (table): the record field used as key, plus fields to look records up by. */
export interface StoreSpec<T> {
  key: keyof T & string;
  indexes?: readonly (keyof T & string)[];
}

/** Lets a migration rewrite existing records when the schema changes. */
export interface UpgradeContext<S> {
  copyMapped<From extends keyof S & string, To extends keyof S & string>(
    from: From, to: To, map: (record: S[From]) => S[To],
  ): Promise<void>;
  modifyAll<K extends keyof S & string>(store: K, change: (record: S[K]) => void): Promise<void>;
}

/**
 * One schema version. List every store that is new or changed in this version;
 * `null` deletes a store. Versions must go up (1, 2, 3…) and never be edited once shipped.
 */
export interface Migration<S> {
  version: number;
  stores: { [K in keyof S]?: StoreSpec<S[K]> | null };
  upgrade?: (ctx: UpgradeContext<S>) => Promise<void>;
}

export interface Collection<T> {
  get(key: IndexableType): Promise<T | undefined>;
  put(record: T): Promise<void>;
  delete(key: IndexableType): Promise<void>;
  list(): Promise<T[]>;
  where(index: keyof T & string, value: IndexableType): Promise<T[]>;
  count(): Promise<number>;
}

export interface Database<S> {
  readonly name: string;
  collection<K extends keyof S & string>(store: K): Collection<S[K]>;
  transaction<T>(mode: "r" | "rw", stores: readonly (keyof S & string)[], run: () => Promise<T>): Promise<T>;
  close(): void;
}

function toDexieSchema(spec: StoreSpec<never> | null): string | null {
  if (spec === null) return null;
  return [spec.key, ...(spec.indexes ?? [])].join(", ");
}

/** Opens (and if needed creates or migrates) the app's database. */
export function openDatabase<S extends { [K in keyof S]: object }>(options: {
  appId: AppId;
  migrations: readonly Migration<S>[];
  backend?: Pick<DexieOptions, "indexedDB" | "IDBKeyRange">;
}): Database<S> {
  const name = databaseName(options.appId);
  const dexie = new Dexie(name, options.backend);

  for (const migration of options.migrations) {
    const stores: Record<string, string | null> = {};
    for (const [store, spec] of Object.entries(migration.stores)) {
      stores[store] = toDexieSchema(spec as StoreSpec<never> | null);
    }
    const version = dexie.version(migration.version).stores(stores);
    const { upgrade } = migration;
    if (upgrade) {
      version.upgrade((tx) =>
        upgrade({
          copyMapped: async (from, to, map) => {
            const rows: ReturnType<typeof map>[] = [];
            await tx.table(from).each((record) => { rows.push(map(record)); });
            await tx.table(to).bulkPut(rows);
          },
          modifyAll: async (store, change) => {
            await tx.table(store).toCollection().modify((record) => change(record));
          },
        }),
      );
    }
  }

  return {
    name,
    collection<K extends keyof S & string>(store: K): Collection<S[K]> {
      const table: Table<S[K], IndexableType> = dexie.table(store);
      return {
        get: (key) => table.get(key),
        put: async (record) => {
          await table.put(record);
        },
        delete: (key) => table.delete(key),
        list: () => table.toArray(),
        where: (index, value) => table.where(index).equals(value).toArray(),
        count: () => table.count(),
      };
    },
    transaction: (mode, stores, run) => dexie.transaction(mode, [...stores], run),
    close: () => dexie.close(),
  };
}

/** Removes an app's whole database (used by tests and, later, "delete all data"). */
export function deleteDatabase(appId: AppId): Promise<void> {
  return Dexie.delete(databaseName(appId));
}
