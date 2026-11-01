// Small per-browser preferences (tool, color, view, notes layout). Stored in localStorage, which can
// be unavailable (private windows): every read and write is wrapped, and defaults always work.
import { useCallback, useState } from "react";

const PREFIX = "prime-reader:";

export function readPref<T>(key: string, fallback: T, valid: (v: unknown) => v is T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    const parsed: unknown = raw === null ? undefined : JSON.parse(raw);
    return valid(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function writePref(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Not remembered this time; nothing else depends on it.
  }
}

/** useState that is remembered in this browser. */
export function usePref<T>(key: string, fallback: T, valid: (v: unknown) => v is T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => readPref(key, fallback, valid));
  const set = useCallback(
    (next: T) => {
      setValue(next);
      writePref(key, next);
    },
    [key],
  );
  return [value, set];
}

export const oneOf =
  <T extends string>(...options: T[]) =>
  (v: unknown): v is T =>
    typeof v === "string" && (options as string[]).includes(v);
