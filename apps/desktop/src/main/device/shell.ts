// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Commands on a person's computer".
import { statSync } from "node:fs";
import { win32 } from "node:path";

const isFile = (path: string) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

/** Git for Windows keeps `git.exe` in `cmd` or `bin`, and Bash in `bin` beside it. */
const bashBeside = (git: string) => win32.join(git, "..", "..", "bin", "bash.exe");

/**
 * The Bash a command runs in, or null without one. Never a plain `sh`, since Hermes's scripts use
 * what only Bash has, and on Windows never a `bash.exe` from the path: that one is the Linux subsystem's.
 */
export function findShell(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  exists: (path: string) => boolean = isFile,
): string | null {
  if (platform !== "win32") return ["/bin/bash", "/usr/bin/bash"].find(exists) ?? null;
  const values = new Map(Object.entries(env).map(([name, value]) => [name.toUpperCase(), value]));
  const programs = [
    values.get("PROGRAMFILES") ?? "C:\\Program Files",
    values.get("PROGRAMFILES(X86)") ?? "C:\\Program Files (x86)",
    ...(values.get("LOCALAPPDATA")
      ? [win32.join(values.get("LOCALAPPDATA") ?? "", "Programs")]
      : []),
  ];
  const onPath = (values.get("PATH") ?? "")
    .split(";")
    .filter((folder) => win32.isAbsolute(folder))
    .map((folder) => win32.join(folder, "git.exe"))
    .filter(exists);
  return (
    [...programs.map((folder) => win32.join(folder, "Git", "cmd", "git.exe")), ...onPath]
      .map(bashBeside)
      .find(exists) ?? null
  );
}
