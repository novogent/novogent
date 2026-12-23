import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

import { profileDirectory } from "./discovery";
import { writeInOrder } from "./file-writes";
import type { HermesHub } from "./hub";
import { hermesRoot, profileFolder } from "./install";
import { assertProfileName } from "./profile-name";
import { ProfileRefused } from "./profiles";

export const stage = z.enum(["look", "model", "company"]);
export const request = z.string().regex(/^[a-f0-9]{64}$/);
export const receipt = z.strictObject({
  proof: z.string().regex(/^[0-9]+:[0-9]+:[0-9]+$/),
  done: z.array(stage).max(stage.options.length),
  look: z.enum(["saved", "unavailable"]),
});
const saved = receipt.extend({ request });
type Saved = z.infer<typeof saved>;

function conflict() {
  return new ProfileRefused("The profile is already in use");
}

async function change<T>(
  hub: HermesHub,
  name: string,
  update: (
    previous: Saved | null,
    proof: () => Promise<string | null>,
  ) => Promise<{ next: Saved | null; value: T }>,
) {
  assertProfileName(name);
  if (name === "default") throw conflict();
  const root = await realpath(hermesRoot(hub.install));
  const dir = join(root, "novogent");
  const path = join(dir, `making-${name}.json`);
  return writeInOrder(path, async () => {
    await mkdir(dir, { recursive: true });
    if ((await realpath(dir)) !== dir) throw conflict();
    const absent = (error: unknown) => {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
      throw error;
    };
    // A rename leaves the old name's deletion record unfinished for good. Hermes gives such a name
    // out again once its directory is gone, and so does this.
    const freed = async () =>
      (await lstat(profileFolder({ home: root }, name)).catch(absent)) === null;
    const proof = async () => {
      const row = await profileDirectory(root, name, freed).catch(absent);
      return row?.proof ?? null;
    };
    const existing = await readFile(path, "utf8").catch(absent);
    const previous = existing === null ? null : saved.parse(JSON.parse(existing));
    const { next, value } = await update(previous, proof);
    if (next === previous) return value;
    if (next) {
      const tmp = `${path}.${randomUUID()}.tmp`;
      await writeFile(tmp, JSON.stringify(next), { flag: "wx", mode: 0o600 });
      await rename(tmp, path).catch(async (error: unknown) => {
        await rm(tmp, { force: true });
        throw error;
      });
    } else await rm(path);
    return value;
  });
}

/** A matching request may resume only the directory it made. No draft or archive is stored. */
export async function begin(
  hub: HermesHub,
  name: string,
  key: string,
  create: () => Promise<void>,
): Promise<z.output<typeof receipt>> {
  request.parse(key);
  return change(hub, name, async (previous, proof) => {
    const current = await proof();
    if (current) {
      if (previous?.request !== key || previous.proof !== current) throw conflict();
      return {
        next: previous,
        value: receipt.parse({ proof: current, done: previous.done, look: previous.look }),
      };
    }
    await create();
    const made = await proof();
    if (!made) throw conflict();
    const value = receipt.parse({ proof: made, done: [], look: "saved" });
    return { next: { ...value, request: key }, value };
  });
}

/** Whether Novogent is still making this Bot, whose own steps give it the plugin. */
export const beingMade = (hub: HermesHub, name: string, expected: string): Promise<boolean> =>
  name === "default"
    ? Promise.resolve(false)
    : change(hub, name, async (previous) => ({
        next: previous,
        value: previous?.proof === expected && !previous.done.includes("company"),
      }));

/** Only a profile Novogent was creating can finish plugin setup before the peer is admitted. */
export async function finishPlugin(
  hub: HermesHub,
  name: string,
  expected: string,
  enable: () => Promise<void>,
) {
  if (name === "default") return false;
  return change(hub, name, async (previous, proof) => {
    if (
      !previous ||
      previous.proof !== expected ||
      previous.done.includes("company") ||
      (await proof()) !== expected
    )
      return { next: previous, value: false };
    await enable();
    return { next: previous, value: (await proof()) === expected };
  });
}

/** A saved plan already holds the new Bot's ID. It may retry after the last receipt was consumed. */
export async function resume(hub: HermesHub, name: string, key: string, expected: string) {
  return change(hub, name, async (previous) => {
    const listed = await hub.discover([name]);
    if (!listed.profiles.some((row) => row.profile.name === name && row.proof === expected))
      throw conflict();
    if (previous && (previous.request !== key || previous.proof !== expected)) throw conflict();
    const value = receipt.parse({
      proof: expected,
      done: previous?.done ?? [],
      look: previous?.look ?? "saved",
    });
    return { next: previous ?? { ...value, request: key }, value };
  });
}

export async function completed(
  hub: HermesHub,
  name: string,
  key: string,
  step: z.infer<typeof stage> | "finish",
  look: "saved" | "unavailable",
) {
  return change(hub, name, async (previous, proof) => {
    if (!previous || previous.request !== key || previous.proof !== (await proof()))
      throw conflict();
    if (step === "finish") {
      if (!stage.options.every((s) => previous.done.includes(s))) throw conflict();
      return { next: null, value: undefined };
    }
    const done = Array.from(new Set([...previous.done, step]));
    return {
      next: { ...previous, done, look: step === "look" ? look : previous.look },
      value: undefined,
    };
  });
}
