import { existsSync, lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { layoutOf, type Layout } from "./layout";
import { writeAtomic } from "./state";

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

export function companionLayout(base: string, address: string) {
  const parent = join(base, "companions");
  const layout = layoutOf(join(parent, "hermes-" + companionName.parse(address)));
  const workspace = join(layout.home, "workspace");
  const state = join(layout.home, "companion.json");
  for (const path of [
    parent,
    layout.home,
    workspace,
    layout.hermesHome,
    layout.hermesLocks,
    state,
  ]) {
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (stat && (path === state ? !stat.isFile() || stat.nlink !== 1 : !stat.isDirectory()))
      throw new Error("Invalid companion folder");
  }
  if (existsSync(layout.database) || existsSync(layout.state))
    throw new Error("Company home in use");
  return { layout, workspace };
}

export function pairedCompanion(layout: Layout) {
  const path = join(layout.home, "companion.json");
  if (!existsSync(path)) return null;
  const result = paired.safeParse(JSON.parse(readFileSync(path, "utf8")));
  if (!result.success) throw new Error("Invalid companion record");
  return result.data;
}

export function saveCompanion(layout: Layout, entry: PairedCompanion) {
  const valid = paired.safeParse(entry);
  if (!valid.success) throw new Error("Invalid companion record");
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
