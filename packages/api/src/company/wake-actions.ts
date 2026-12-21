import { randomUUID } from "node:crypto";
import { renameSync } from "node:fs";
import { lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";

import type { HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { DEFAULT_KEEP_AWAKE_MODE, KeepAwakeDesk, type KeepAwakeOptions } from "../keep-awake";
import { keepAwakeModeSchema, keepAwakeSchema, type KeepAwake } from "../schemas/health";
import { BindingError } from "./bindings";

const preference = z.strictObject({ mode: keepAwakeModeSchema });
export const wakeAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("get") }),
  preference.extend({ op: z.literal("set") }),
]);
export type WakeAction = z.infer<typeof wakeAction>;

export const wakeResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("get"), value: keepAwakeSchema.strict() }),
  z.strictObject({ op: z.literal("set"), value: keepAwakeSchema.strict() }),
]);
export type WakeResult = z.infer<typeof wakeResult>;

async function readMode(path: string): Promise<KeepAwake["mode"]> {
  try {
    if (!(await lstat(dirname(path))).isDirectory() || !(await lstat(path)).isFile())
      throw new BindingError("unreachable");
    return preference.parse(JSON.parse(await readFile(path, "utf8"))).mode;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return DEFAULT_KEEP_AWAKE_MODE;
    throw new BindingError("unreachable");
  }
}

async function saveMode(path: string, mode: KeepAwake["mode"], signal: AbortSignal) {
  try {
    await mkdir(dirname(path), { recursive: true });
    if (!(await lstat(dirname(path))).isDirectory()) throw new BindingError("unreachable");
    const staged = `${path}.${randomUUID()}.tmp`;
    try {
      await writeFile(staged, JSON.stringify({ mode }) + "\n", { flag: "wx", mode: 0o600, signal });
      // A disconnected session cannot race a later session's write between the check and rename.
      signal.throwIfAborted();
      renameSync(staged, path);
    } catch (error) {
      await rm(staged, { force: true }).catch(() => undefined);
      throw error;
    }
  } catch {
    throw new BindingError("unreachable");
  }
}

interface Peer {
  desk: KeepAwakeDesk;
  path: string;
  signal: AbortSignal;
  pending: Promise<void>;
}
const peers = new WeakMap<HermesHub, Peer>();

/** Called after activation. The connection owns the hold, the Hermes home owns just the mode. */
export async function startPeerWake(
  hub: HermesHub,
  signal: AbortSignal,
  options: KeepAwakeOptions = {},
): Promise<void> {
  signal.throwIfAborted();
  const current = peers.get(hub);
  if (current) {
    if (current.signal !== signal) throw new BindingError("duplicate");
    return current.pending;
  }
  const home = hub.install.home;
  if (!home || !isAbsolute(home)) throw new BindingError("unreachable");
  const path = join(home, "novogent", "keep-awake.json");
  const desk = new KeepAwakeDesk(
    () => readMode(path),
    async () => hub,
    options,
  );
  // An unreadable preference leaves the hold off. The owner can repair it with a new choice.
  const pending = desk.start().catch((error: unknown) => {
    if (!(error instanceof BindingError)) throw error;
  });
  const peer = { desk, path, signal, pending };
  peers.set(hub, peer);
  const stop = () => {
    if (peers.get(hub) !== peer) return;
    peers.delete(hub);
    desk.stop();
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    await peer.pending;
  } catch (error) {
    signal.removeEventListener("abort", stop);
    stop();
    throw error;
  }
}

/** The verified default profile represents the selected machine. No path travels over the wire. */
export async function executeWake(
  hub: HermesHub,
  profile: string,
  action: WakeAction,
): Promise<WakeResult> {
  if (profile !== "default") throw new ORPCError("FORBIDDEN");
  const peer = peers.get(hub);
  if (!peer) throw new BindingError("unreachable");
  const run = peer.pending.then(async () => {
    if (peers.get(hub) !== peer) throw new BindingError("unreachable");
    peer.signal.throwIfAborted();
    if (action.op === "set") {
      await saveMode(peer.path, action.mode, peer.signal);
      await peer.desk.refresh();
    }
    const value = await peer.desk.state();
    peer.signal.throwIfAborted();
    return { op: action.op, value };
  });
  peer.pending = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
