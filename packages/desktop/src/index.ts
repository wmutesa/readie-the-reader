// The only code that talks to the desktop app's native features (Tauri). In a web browser every
// function here does nothing and reports that, so the reader works the same without them.
// The Tauri plugins load only inside the desktop app, when they are first used.

/** True inside the Readie desktop apps (macOS and Windows), false in a browser. */
export const isDesktop = (): boolean => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Asks the user to choose a folder. Returns its path, or null if they cancel (or outside the desktop app). */
export async function chooseFolder(title: string): Promise<string | null> {
  if (!isDesktop()) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const picked = await open({ directory: true, multiple: false, title });
  return typeof picked === "string" ? picked : null;
}

/** Joins a folder path and a file name with the separator the folder's system uses. */
export function joinPath(folder: string, name: string): string {
  const sep = folder.includes("\\") && !folder.includes("/") ? "\\" : "/";
  return `${folder.replace(/[\\/]+$/, "")}${sep}${name}`;
}

/** Writes a file into a folder the user chose. Replaces the file if it exists. */
export async function writeFile(path: string, data: Uint8Array): Promise<void> {
  const { writeFile: write } = await import("@tauri-apps/plugin-fs");
  await write(path, data);
}
