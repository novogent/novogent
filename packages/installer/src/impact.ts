import { lstatSync, readdirSync, statSync } from "node:fs";
import { isAbsolute, join } from "node:path";

import { companionLayout, companionName, pairedCompanion } from "./companion-config";
import { inspectHome } from "./detect/hermes";
import { layoutOf, serviceHome, type Layout } from "./layout";
import { readEnvFile, readState, type HermesChoice } from "./state";
import { serviceName } from "./steps/service";
import type { Translate } from "./strings";

/** stat follows links and identifies hard links even when their real paths differ. */
function identity(path: string | null, kind: "file" | "directory") {
  if (!path || !isAbsolute(path)) return null;
  const stat = statSync(path, { bigint: true, throwIfNoEntry: false });
  if (!stat?.ino || !(kind === "file" ? stat.isFile() : stat.isDirectory())) return null;
  return `file:${stat.dev}:${stat.ino}`;
}

type Resources = Pick<HermesChoice, "bin" | "agentDir" | "home" | "lockDir">;

function resources(layout: Layout, choice: Resources) {
  const ids = new Set([
    identity(choice.bin, "file"),
    identity(choice.agentDir, "directory"),
    identity(choice.home, "directory"),
    identity(choice.lockDir, "directory"),
    `service:${serviceName("server", layout)}`,
  ]);
  if (lstatSync(layout.node, { throwIfNoEntry: false })) ids.add(identity(layout.node, "file"));
  if (
    choice.home &&
    isAbsolute(choice.home) &&
    lstatSync(join(choice.home, "gateway_state.json"), { throwIfNoEntry: false })
  ) {
    const { pid, alive } = inspectHome(choice.home).gateway;
    if (!pid) ids.add(null);
    else if (alive) ids.add(`gateway:${pid}`);
  }
  return ids;
}

/** Local companions a company Hermes update could restart, even if they are offline. */
export function sharedCompanions(home: string): string[] {
  const rootHome = serviceHome(home);
  if (rootHome !== home) return sharedCompanions(rootHome).length ? ["unknown"] : [];
  const affected = new Set<string>();
  try {
    const company = layoutOf(home);
    const root = join(home, "companions");
    if (!statSync(home).isDirectory()) return ["unknown"];
    const parent = lstatSync(root, { throwIfNoEntry: false });
    if (!parent) return [];
    if (!parent.isDirectory()) return ["unknown"];
    const prefix = "hermes-";
    const names = readdirSync(root)
      .filter((name) => name.startsWith(prefix))
      .sort();
    if (!names.length) return [];
    const choice = readState(company)?.hermes;
    if (!choice) return ["unknown"];
    const primary = resources(company, choice);
    // The running server can still be using settings that repair is about to replace.
    const env = readEnvFile(company.env);
    if (env.HERMES_BIN) primary.add(identity(env.HERMES_BIN, "file"));
    for (const dir of [env.HERMES_AGENT_DIR, env.HERMES_HOME, env.HERMES_GATEWAY_LOCK_DIR])
      if (dir) primary.add(identity(dir, "directory"));

    for (const name of names) {
      try {
        const address = companionName.parse(name.slice(prefix.length));
        const layout = layoutOf(join(root, name), "companion");
        if (!lstatSync(layout.home).isDirectory()) throw new Error("Invalid companion folder");
        // An aliased lock or home already identifies the affected installation. The normal
        // companion layout check refuses those paths before it opens the pairing record.
        const aliases = [
          identity(layout.hermesHome, "directory"),
          identity(layout.hermesLocks, "directory"),
          identity(layout.node, "file"),
        ];
        if (aliases.some((id) => id !== null && primary.has(id))) {
          affected.add(address);
          continue;
        }
        const peer = companionLayout(home, address, "install");
        const record = pairedCompanion(peer.layout);
        if (!record) throw new Error("Missing companion record");
        const other = resources(peer.layout, {
          bin: record.bin,
          agentDir: record.agentDir,
          home: layout.hermesHome,
          lockDir: layout.hermesLocks,
        });
        if ([...other].some((id) => id !== null && primary.has(id))) affected.add(address);
        else if (primary.has(null) || other.has(null)) affected.add("unknown");
      } catch {
        affected.add("unknown");
      }
    }
  } catch {
    affected.add("unknown");
  }
  return [...affected];
}

export function sharedHermesWarning(home: string, t: Translate): string | null {
  const names = sharedCompanions(home).map((name) =>
    name === "unknown" ? t("hermes.unknown") : name,
  );
  return names.length ? t("hermes.shared", { names: names.join(", ") }) : null;
}
