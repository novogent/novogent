import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The real checkout, which owns the installed Drizzle the fixture schemas import. */
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");

/** A throwaway workspace tree; paths are repository-relative inside it. */
export const createWorkspace = (files: Record<string, string>): string => {
  const root = mkdtempSync(join(tmpdir(), "ctx-workspace-"));
  writeFiles(root, files);
  return root;
};

export const writeFiles = (root: string, files: Record<string, string>): void => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
};

export const removeWorkspace = (root: string): void =>
  rmSync(root, { recursive: true, force: true });

/**
 * Link the checkout's drizzle-orm into a fixture unit's node_modules, so the
 * fixture schema and the loader resolve one Drizzle instance as the real
 * `packages/db` does.
 */
export const linkDrizzle = (root: string, unitDir: string): void => {
  const require = createRequire(join(REPO_ROOT, "packages/db/package.json"));
  let dir = dirname(require.resolve("drizzle-orm"));
  while (!existsSync(join(dir, "package.json"))) dir = dirname(dir);
  const target = join(root, unitDir, "node_modules/drizzle-orm");
  mkdirSync(dirname(target), { recursive: true });
  symlinkSync(dir, target, "dir");
};

export const manifest = (name: string, extra: Record<string, unknown> = {}): string =>
  JSON.stringify({ name, type: "module", ...extra }, null, 2);
