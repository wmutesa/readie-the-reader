import { createContext, useContext, type ReactNode } from "react";

/** Which app is running. Also used as the storage namespace prefix. */
export type AppId = "wrider" | "writer" | "reader" | "board" | "journal" | "teach";

/** Suite = all tools with cross-tool features; standalone = one sellable app. */
export type AppMode = "suite" | "standalone";

export type ToolId =
  | "home"
  | "writer"
  | "reader"
  | "board"
  | "journal"
  | "teach"
  | "settings"
  | "files";

export interface AppContextValue {
  mode: AppMode;
  appId: AppId;
  tools: readonly ToolId[];
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppContextProvider({
  value,
  children,
}: {
  value: AppContextValue;
  children: ReactNode;
}) {
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) {
    throw new Error("useAppContext must be used inside <AppContextProvider>");
  }
  return value;
}
