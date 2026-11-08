// When the browser has no room left for Readie's data. Writes go through guardWrite: a full disk is
// remembered (so the reader can say so, and keep working), and any other error is passed on as before.
import { useSyncExternalStore } from "react";

/** True when the error means "no space left" for this site, whichever layer reports it (Dexie wraps it). */
export function isQuotaError(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== "object" || depth > 3) return false;
  const e = error as { name?: unknown; code?: unknown; message?: unknown; inner?: unknown };
  if (e.name === "QuotaExceededError" || e.name === "QuotaExceeded") return true;
  if (e.code === 22 || e.code === 1014) return true;
  if (typeof e.message === "string" && /quota|no space|storage is full/i.test(e.message)) return true;
  return isQuotaError(e.inner, depth + 1);
}

let full = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listen) => listen());

/** Whether the last write hit a full disk and nothing has been saved since. */
export function useStorageFull(): boolean {
  return useSyncExternalStore(
    (listen) => {
      listeners.add(listen);
      return () => listeners.delete(listen);
    },
    () => full,
    () => false,
  );
}

/**
 * Runs one write. Returns true when it was saved. A full disk is remembered and returns false (the
 * reader keeps working); any other error is thrown as before. A saved write clears the warning.
 */
export async function guardWrite(write: () => Promise<unknown>): Promise<boolean> {
  try {
    await write();
    if (full) {
      full = false;
      emit();
    }
    return true;
  } catch (error) {
    if (!isQuotaError(error)) throw error;
    if (!full) {
      full = true;
      emit();
    }
    return false;
  }
}

/** The message for a failed open or save: the storage message when the disk is full, else the error's own text. */
export function storageMessage(error: unknown, fallback: string): string {
  if (isQuotaError(error)) return "Readie’s storage on this device is full. Remove a document or export your notes, then try again.";
  return error instanceof Error ? error.message : fallback;
}

/** Test helper: forget the warning. */
export function resetStorageFullForTests() {
  full = false;
  emit();
}

/** Share of the browser's space for this site in use (0–1), or null when the browser cannot say. */
export async function storageShare(): Promise<number | null> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (!estimate || !estimate.quota) return null;
    return (estimate.usage ?? 0) / estimate.quota;
  } catch {
    return null;
  }
}

/** The early warning starts at 80% full (you can still save then; a full disk is handled above). */
export const NEAR_FULL = 0.8;

export function isNearFull(share: number | null): boolean {
  return share !== null && share >= NEAR_FULL;
}
