import { existsSync, openAsBlob, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import {
  backupFiles,
  canBackUp,
  isBackupName,
  isIncomplete,
  backupSummarySchema,
  sidecarOf,
} from "@novogent/installer/backup";

import type { KeptBackup } from "../schemas/backups";

/** Where the server serves a backup kept on it, for the owner to download. */
export const BACKUP_FILE_ROUTE = "/api/backups/:name";

/** The backups kept in the installation's `backups/`, newest first, from the summary beside each. */
export function keptBackups(home: string): KeptBackup[] {
  const { folder } = backupFiles(home);
  if (!existsSync(folder)) return [];
  const kept: KeptBackup[] = [];
  for (const name of readdirSync(folder).filter(isBackupName)) {
    const file = join(folder, name);
    try {
      const manifest = backupSummarySchema.parse(JSON.parse(readFileSync(sidecarOf(file), "utf8")));
      kept.push({
        name,
        at: manifest.createdAt,
        size: statSync(file).size,
        memory: manifest.honcho,
        complete: !isIncomplete(manifest.missing),
        beforeRestore: name.endsWith("-before-restore.age"),
      });
    } catch {
      // A backup without its summary is still on the disk; the list shows what it can read.
    }
  }
  return kept.toSorted((a, b) => b.at.localeCompare(a.at));
}

const plain = (status: number, text: string) =>
  new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/**
 * Serves a backup to the superadmin: it holds every secret of the company, though it opens only
 * with the recovery key. The name must be one of the backups the server keeps.
 */
export async function serveBackup(
  name: string,
  deps: { superadmin: boolean; installation: string | undefined },
): Promise<Response> {
  if (!deps.superadmin) return plain(403, "Only the owner downloads backups.");
  if (!deps.installation || !canBackUp(deps.installation))
    return plain(404, "This server keeps no backups.");
  if (!isBackupName(name)) return plain(400, "Not a backup's name.");
  const file = join(backupFiles(deps.installation).folder, name);
  if (!existsSync(file)) return plain(404, "Not found.");
  return new Response(await openAsBlob(file), {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="${name}"`,
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
    },
  });
}
