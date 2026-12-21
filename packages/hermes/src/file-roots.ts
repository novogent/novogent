import { realpath } from "node:fs/promises";
import { isAbsolute, join, sep } from "node:path";

import { hermesRoot, profileFolder, type HermesInstall } from "./install";
import { assertProfileName } from "./profile-name";

export interface FileOwner {
  profile: string;
  workspace: string | undefined;
}

const caches = [
  "cache",
  "image_cache",
  "audio_cache",
  "video_cache",
  "document_cache",
  "browser_screenshots",
];

export function protectedPath(parts: string[]) {
  return parts.some((part) => /^(\.git|\.env(\..*)?|\.envrc)$/i.test(part));
}

export async function fileRoots(
  install: HermesInstall,
  bot: FileOwner,
  kind: "reply" | "staged" | "image" | "recording",
): Promise<string[]> {
  assertProfileName(bot.profile);
  const [base, workspace] = await Promise.all([
    realpath(hermesRoot(install)).catch(() => null),
    bot.workspace ? realpath(bot.workspace).catch(() => null) : null,
  ]);
  const roots: string[] = [];
  if (base) {
    const home = profileFolder({ home: base }, bot.profile);
    if (kind !== "staged") roots.push(...caches.map((dir) => join(home, dir)));
    if (kind === "image") roots.push(join(home, "images"));
    if (kind !== "reply") roots.push(join(home, "attachments"));
  }
  if (workspace)
    roots.push(kind === "staged" ? join(workspace, ".hermes", "attachments") : workspace);
  // A symlink replacing an entire cache must not widen the roots to a different profile.
  const real = await Promise.all(roots.map((root) => realpath(root).catch(() => null)));
  return roots.filter((root, index) => root === real[index]);
}

export async function servedPath(path: string, roots: string[]): Promise<string | null> {
  if (!isAbsolute(path) || path.includes("\0") || protectedPath(path.split(sep))) return null;
  const real = await realpath(path).catch(() => null);
  if (!real || protectedPath(real.split(sep))) return null;
  return roots.some((root) => real.startsWith(root + sep)) ? real : null;
}
