import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { linkPlugin } from "@novogent/hermes/plugin-links";

import { layoutOf } from "../layout";
import { parseEnv, readInstallation } from "../state";
import { importHermes, isOwnHome } from "../steps/hermes";
import { HonchoError, restoreHoncho, type HonchoProblem } from "../steps/honcho";
import { openArchive, WORKSPACE_ENTRY } from "./archive";
import { BackupError } from "./errors";
import { isRecoveryKey, keyIsWhole, recoveryKeyIn } from "./keys";
import {
  databaseOf,
  hermesHomeOf,
  manifestSchema,
  PARTS,
  requireCompanyDatabase,
  type BackupManifest,
} from "./make";
import { holdRunning } from "./running";
import { backupFiles } from "./settings";

export interface OpenedBackup {
  /** Where it was opened, inside the installation's `backups/`; the restore removes it. */
  folder: string;
  manifest: BackupManifest;
}

/**
 * Opens a backup with the recovery key (the key alone or the key file Settings saves), to read what
 * it holds before putting it in place.
 */
export async function openBackup(
  home: string,
  file: string,
  keyText: string,
): Promise<OpenedBackup> {
  const key = recoveryKeyIn(keyText);
  if (!isRecoveryKey(key) || !(await keyIsWhole(key)))
    throw new BackupError("wrongKey", "Not a recovery key");
  const folder = join(backupFiles(home).folder, `.restore-${process.pid}-${Date.now()}`);
  try {
    await openArchive(file, key, folder);
  } catch (error) {
    rmSync(folder, { recursive: true, force: true });
    const message = String(error);
    if (/identit|no matching|could not decrypt|incorrect/i.test(message))
      throw new BackupError("wrongKey", "The recovery key does not open this backup");
    throw new BackupError("notABackup", `Not a backup Novogent can open: ${message}`);
  }
  try {
    const manifest = manifestSchema.parse(
      JSON.parse(readFileSync(join(folder, PARTS.manifest), "utf8")),
    );
    requireCompanyDatabase(folder);
    return { folder, manifest };
  } catch {
    rmSync(folder, { recursive: true, force: true });
    throw new BackupError(
      "notABackup",
      "The backup needs a compatible manifest and company database",
    );
  }
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Moves the backup's machine paths in Hermes's settings (the working folder's skills, each Bot's
 * home) to this installation's, for a backup taken where the folders were elsewhere.
 */
export function movePaths(hermesHome: string, moves: ReadonlyArray<[from: string, to: string]>) {
  const changes = moves
    .filter(([from, to]) => from !== to)
    .toSorted(([a], [b]) => b.length - a.length)
    .map(([from, to]) => [new RegExp(`${escape(from)}(?=[/\\\\"'\\s,\\]}]|$)`, "gm"), to] as const);
  if (changes.length === 0) return;
  const profiles = join(hermesHome, "profiles");
  const files = [
    join(hermesHome, "config.yaml"),
    join(hermesHome, "novogent", "workspace.json"),
    ...(existsSync(profiles)
      ? readdirSync(profiles).map((profile) => join(profiles, profile, "config.yaml"))
      : []),
  ];
  for (const file of files) {
    if (!existsSync(file)) continue;
    const before = readFileSync(file, "utf8");
    const after = changes.reduce((text, [from, to]) => text.replace(from, () => to), before);
    if (after !== before) writeFileSync(file, after);
  }
}

/**
 * Hermes's import writes a `hermes -p <Bot>` script to `~/.local/bin` for every profile it brings,
 * which runs the Bot of the default Hermes home. For Novogent's own home that is another home, so
 * the scripts the import added are removed; one that was there before stays.
 */
function aliasScripts(): { removeNew: (profiles: readonly string[]) => void } {
  const folder = join(homedir(), ".local", "bin");
  const list = () => new Set(existsSync(folder) ? readdirSync(folder) : []);
  const before = list();
  return {
    removeNew(profiles) {
      for (const profile of profiles) {
        const name = process.platform === "win32" ? `${profile}.bat` : profile;
        if (before.has(name)) continue;
        const file = join(folder, name);
        if (!existsSync(file)) continue;
        if (
          new RegExp(`\\bhermes\\S*\\s+-p\\s+${escape(profile)}\\b`).test(
            readFileSync(file, "utf8"),
          )
        )
          rmSync(file, { force: true });
      }
    },
  };
}

export type RestoreStep = "hermes" | "database" | "workspace" | "memory";

export interface RestoreResult {
  /** Lines Hermes printed when its import left files out. */
  hermesNote: string | null;
  /** Where the working folder that was here went, when it had anything in it. */
  workspaceAside: string | null;
  /** The Honcho put back, none in the backup, or why it could not be put back. */
  memory: "restored" | "absent" | HonchoProblem;
}

/**
 * Puts an opened backup in place of this installation's data: Hermes's home through Hermes's own
 * import, Novogent's database and secret, the working folder (the one here is moved aside, never
 * deleted) and memory's Honcho. The server and the gateway must be stopped first.
 */
export async function restoreOpened(
  home: string,
  opened: OpenedBackup,
  options: { step?: (step: RestoreStep) => void; now?: Date } = {},
): Promise<RestoreResult> {
  const layout = layoutOf(home);
  const state = readInstallation(layout);
  if (!state) throw new BackupError("notInstalled", `No installation at ${home}`);
  const { folder, manifest } = opened;
  const part = (path: string) => join(folder, path);
  const release = holdRunning(backupFiles(home).running);
  try {
    // The extracted database can change while the installation takes its undo backup.
    requireCompanyDatabase(folder);
    options.step?.("hermes");
    const hermesHome = hermesHomeOf(state);
    const aliases = aliasScripts();
    const imported = await importHermes(state.hermes, part(PARTS.hermes));
    if (isOwnHome(state.hermes)) {
      const profiles = join(hermesHome, "profiles");
      aliases.removeNew(existsSync(profiles) ? readdirSync(profiles) : []);
    }
    if (imported.outcome === "refused") throw new BackupError("hermes", imported.lines);
    const hermesNote = imported.outcome === "incomplete" ? imported.lines : null;
    movePaths(hermesHome, [
      [manifest.hermes.home, hermesHome],
      [manifest.workspace, state.workspace],
    ]);
    for (const [profile, plugins] of Object.entries(manifest.hermes.links))
      for (const plugin of plugins) await linkPlugin({ home: hermesHome }, profile, plugin);

    options.step?.("database");
    const database = databaseOf(layout);
    for (const sidecar of ["-wal", "-shm"]) rmSync(`${database}${sidecar}`, { force: true });
    copyFileSync(part(PARTS.database), database);
    copyFileSync(part(PARTS.secret), layout.secret);
    chmodSync(layout.secret, 0o600);
    if (existsSync(part(PARTS.ownerCode))) {
      copyFileSync(part(PARTS.ownerCode), layout.ownerCode);
      chmodSync(layout.ownerCode, 0o600);
    }

    let workspaceAside: string | null = null;
    if (existsSync(part(WORKSPACE_ENTRY))) {
      options.step?.("workspace");
      if (existsSync(state.workspace) && readdirSync(state.workspace).length > 0) {
        const stamp = (options.now ?? new Date()).toISOString().replace(/[:.]/g, "-");
        workspaceAside = `${state.workspace}-before-restore-${stamp}`;
        renameSync(state.workspace, workspaceAside);
      } else rmSync(state.workspace, { recursive: true, force: true });
      try {
        renameSync(part(WORKSPACE_ENTRY), state.workspace);
      } catch {
        // Another disk: copied instead of moved.
        cpSync(part(WORKSPACE_ENTRY), state.workspace, { recursive: true });
      }
    }

    let memory: RestoreResult["memory"] = "absent";
    if (manifest.honcho) {
      options.step?.("memory");
      try {
        await restoreHoncho(home, {
          settings: parseEnv(readFileSync(part(PARTS.honchoEnv), "utf8")),
          dump: part(PARTS.honchoDump),
          serverPort: state.port,
        });
        memory = "restored";
      } catch (error) {
        memory = error instanceof HonchoError ? error.problem : "start";
      }
    }
    return { hermesNote, workspaceAside, memory };
  } finally {
    rmSync(folder, { recursive: true, force: true });
    release();
  }
}
