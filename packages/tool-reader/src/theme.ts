// The reader's light, dark or system look. One place owns it, so every part of the reader (and the
// notes folder export, which must match the screen) agrees.
import { useEffect, useSyncExternalStore } from "react";
import type { Theme } from "./MoreMenu";
import { oneOf, usePref } from "./prefs";

export const isTheme = oneOf<Theme>("light", "dark", "system");

// Whether the system is in dark mode, kept up to date when it changes.
const DARK_QUERY = "(prefers-color-scheme: dark)";
const subscribeDark = (change: () => void) => {
  const query = window.matchMedia?.(DARK_QUERY);
  query?.addEventListener("change", change);
  return () => query?.removeEventListener("change", change);
};
const systemIsDark = () => window.matchMedia?.(DARK_QUERY).matches === true;

export interface ThemeState {
  theme: Theme;
  setTheme(theme: Theme): void;
  /** The look on screen right now: true for dark pages and white ink. */
  dark: boolean;
}

/** The remembered theme, applied to the whole page (pure black and white). */
export function useTheme(): ThemeState {
  const [theme, setTheme] = usePref<Theme>("theme", "light", isTheme);
  const systemDark = useSyncExternalStore(subscribeDark, systemIsDark, () => false);
  const dark = theme === "dark" || (theme === "system" && systemDark);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [theme]);

  return { theme, setTheme, dark };
}
