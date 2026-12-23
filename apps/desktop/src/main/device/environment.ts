import { posix, win32 } from "node:path";

/** Everything a command sees of the app's environment, beside `PATH`; nothing else is passed on. */
const POSIX = [
  "HOME",
  "USER",
  "LOGNAME",
  "LANG",
  "LANGUAGE",
  "LC_ALL",
  "LC_COLLATE",
  "LC_CTYPE",
  "LC_MESSAGES",
  "LC_MONETARY",
  "LC_NUMERIC",
  "LC_TIME",
  "TMPDIR",
  "DISPLAY",
  "WAYLAND_DISPLAY",
  "XAUTHORITY",
  "XDG_RUNTIME_DIR",
];
const WINDOWS = [
  "USERPROFILE",
  "HOMEDRIVE",
  "HOMEPATH",
  "USERNAME",
  "LANG",
  "TEMP",
  "TMP",
  "SystemRoot",
  "SystemDrive",
  "windir",
  "ComSpec",
  "PATHEXT",
  "OS",
  "PROCESSOR_ARCHITECTURE",
  "NUMBER_OF_PROCESSORS",
  "APPDATA",
  "LOCALAPPDATA",
  "ProgramData",
  "ProgramFiles",
  "ProgramFiles(x86)",
  "ProgramW6432",
  "CommonProgramFiles",
  "CommonProgramFiles(x86)",
  "CommonProgramW6432",
];

/**
 * The environment of a command on this computer. `appFolders` are the app's own, which an AppImage
 * and a development run put on `PATH`; a relative entry would name another folder in each command.
 */
export function commandEnvironment(
  env: NodeJS.ProcessEnv,
  appFolders: readonly string[],
  platform: NodeJS.Platform = process.platform,
): Record<string, string> {
  const { delimiter, isAbsolute, relative } = platform === "win32" ? win32 : posix;
  const within = (folder: string, path: string) => {
    const way = relative(folder, path);
    return way === "" || (!way.startsWith("..") && !isAbsolute(way));
  };
  // Windows spells the names in any case, and `Path` in several.
  const plain = (name: string) => (platform === "win32" ? name.toUpperCase() : name);
  const values = new Map(Object.entries(env).map(([name, value]) => [plain(name), value]));
  const path = (values.get("PATH") ?? "")
    .split(delimiter)
    .filter((entry) => isAbsolute(entry) && !appFolders.some((folder) => within(folder, entry)))
    .join(delimiter);
  const seen: Record<string, string> = path ? { PATH: path } : {};
  for (const name of platform === "win32" ? WINDOWS : POSIX) {
    const value = values.get(plain(name));
    if (value) seen[name] = value;
  }
  return seen;
}
