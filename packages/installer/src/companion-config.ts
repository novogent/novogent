import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { basename, isAbsolute, join, relative, sep } from "node:path";

import { z } from "zod";

import { layoutOf, physicalPath, type Layout } from "./layout";
import { readEnvFile, readState, writeAtomic } from "./state";
import { activeVersion } from "./steps/app";

// A name selects a Novogent-owned home. The company never sends a path to the host.
export const companionName = z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/);
export const companionKey = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const companionOrigin = z.string().refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    value === url.origin &&
    (url.protocol === "https:" ||
      (url.protocol === "http:" && url.hostname === "127.0.0.1" && url.port !== ""))
  );
});
export const companionConfig = z.strictObject({
  company: z.uuid(),
  address: companionName,
  origin: companionOrigin,
  bin: z.string().min(1),
  agentDir: z.string().min(1),
  credential: companionKey,
});
export const companionRequest = companionConfig.extend({ grant: companionKey });
const paired = companionConfig.extend({ identity: z.string().regex(/^[0-9a-f]{32}$/) });
export type CompanionConfig = z.infer<typeof companionConfig>;
export type PairedCompanion = z.infer<typeof paired>;

export const connectionFile = (layout: Layout) => join(layout.home, ".connected");

/** The service writes this receipt only after the company accepts its saved credential. */
export function markCompanionConnected(layout: Layout, identity: string): void {
  const version = activeVersion(layout);
  if (layout.role !== "companion" || !version) return;
  writeAtomic(
    connectionFile(layout),
    JSON.stringify({ identity, version, pid: process.pid }),
    0o600,
  );
}

function contains(parent: string, path: string): boolean {
  const child = relative(parent, path);
  return !isAbsolute(child) && child !== ".." && !child.startsWith(".." + sep);
}

/** Pairing and every service start check the paths before Hermes can write into them. */
export function companionLayout(
  root: string,
  address: string,
  mode: "install" | "start" = "start",
) {
  const base = physicalPath(root);
  const company = layoutOf(base);
  const parent = join(base, "companions");
  const layout = layoutOf(join(parent, "hermes-" + companionName.parse(address)), "companion");
  const workspace = join(layout.home, "workspace");
  const plugins = join(layout.hermesHome, "plugins");
  const source = join(layout.current, "hermes-plugin");
  const profiles = join(layout.hermesHome, "profiles");
  for (const path of [
    parent,
    layout.home,
    workspace,
    layout.hermesHome,
    layout.hermesLocks,
    plugins,
    profiles,
    layout.bin,
    layout.versions,
    layout.logs,
    source,
  ]) {
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (stat && !stat.isDirectory()) throw new Error("Invalid companion folder");
  }
  if (existsSync(profiles)) {
    for (const name of readdirSync(profiles)) {
      if (name.startsWith(".")) continue;
      const profile = join(profiles, name);
      if (
        lstatSync(profile).isSymbolicLink() ||
        lstatSync(join(profile, "plugins"), { throwIfNoEntry: false })?.isSymbolicLink()
      )
        throw new Error("Invalid companion profile");
    }
  }
  for (const path of [
    join(layout.home, "companion.json"),
    join(layout.home, ".pairing"),
    connectionFile(layout),
    join(layout.home, ".maintenance"),
    join(layout.hermesHome, "install_id"),
    layout.node,
    join(layout.logs, "server.log"),
  ]) {
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Error("Invalid companion file");
  }
  if (existsSync(layout.database) || existsSync(layout.state) || existsSync(layout.env))
    throw new Error("Company home in use");
  const state = readState(company);
  const env = readEnvFile(company.env);
  for (const path of [
    state?.workspace,
    state?.hermes.home,
    state?.hermes.lockDir,
    env.NOVOGENT_WORKSPACE,
    env.HERMES_HOME,
    env.HERMES_GATEWAY_LOCK_DIR,
  ]) {
    if (!path) continue;
    const owned = physicalPath(path);
    if (contains(owned, layout.home) || contains(layout.home, owned))
      throw new Error("Companion overlaps a company folder");
  }
  if (lstatSync(layout.current, { throwIfNoEntry: false }) && !activeVersion(layout))
    throw new Error("Invalid companion version");
  const link = join(plugins, "novogent");
  const stat = lstatSync(link, { throwIfNoEntry: false });
  if (stat && !stat.isSymbolicLink()) throw new Error("Invalid companion plugin");
  if (
    mode === "start" &&
    (stat || existsSync(join(layout.home, "companion.json"))) &&
    (!stat ||
      !existsSync(link) ||
      !existsSync(source) ||
      realpathSync(link) !== realpathSync(source))
  )
    throw new Error("Invalid companion plugin");
  return { layout, workspace, base, address };
}

function ownsRecord(layout: Layout, address: string) {
  return layout.role === "companion" && basename(layout.home) === "hermes-" + address;
}

export function pairedCompanion(layout: Layout) {
  const path = join(layout.home, "companion.json");
  if (!existsSync(path)) return null;
  const result = paired.safeParse(JSON.parse(readFileSync(path, "utf8")));
  if (!result.success || !ownsRecord(layout, result.data.address))
    throw new Error("Invalid companion record");
  return result.data;
}

export function saveCompanion(layout: Layout, entry: PairedCompanion) {
  const valid = paired.safeParse(entry);
  if (!valid.success || !ownsRecord(layout, valid.data.address))
    throw new Error("Invalid companion record");
  const prior = pairedCompanion(layout);
  if (
    prior &&
    (prior.company !== entry.company ||
      prior.identity !== entry.identity ||
      prior.address !== entry.address)
  )
    throw new Error("Cannot replace a paired installation");
  writeAtomic(join(layout.home, "companion.json"), JSON.stringify(valid.data) + "\n", 0o600);
}
