import type { Database } from "@novogent/db";
import { readEnvFile } from "@novogent/installer";
import {
  detectDocker,
  HonchoError,
  honchoFiles,
  honchoInstalled,
  honchoSupported,
  setUpHoncho,
  type DockerState,
} from "@novogent/installer/honcho";

import type { Context } from "../context";
import type {
  MemoryHost,
  MemoryHostBlocked,
  MemoryHostEvent,
  MemoryHostSetup,
} from "../schemas/memory";
import { streamFrom } from "../live/stream";
import { ensureModelRow, modelAddress, routeOf } from "./model";
import { ownSpaces, readMemoryRow, readMemorySpaces } from "./runtime";

// Memory's Honcho run by Novogent itself, in Docker on the server's machine: the server's side of
// the installer's Honcho step (`@novogent/installer/honcho`), as `novogent onboard` runs it too.

const BLOCKED: Record<Exclude<DockerState, "ready">, MemoryHostBlocked> = {
  missing: "noDocker",
  stopped: "dockerStopped",
  denied: "dockerDenied",
};

type Listener = (event: MemoryHostEvent) => void;
interface Host {
  setup: MemoryHostSetup;
  listeners: Set<Listener>;
}

/** Each workspace's setup outlives the page that started it. */
const hosts = new WeakMap<Database, Host>();

/** Why Novogent cannot run Honcho here now, or null when it can. */
async function blockedNow(home: string | undefined): Promise<MemoryHostBlocked | null> {
  if (!home) return "notInstalled";
  if (!honchoSupported()) return "unsupported";
  const docker = await detectDocker();
  return docker === "ready" ? null : BLOCKED[docker];
}

/** Whether Novogent can run Honcho on this machine, and the setup that runs or last failed. */
export async function memoryHost(
  context: Pick<Context, "db" | "installation">,
): Promise<MemoryHost> {
  return {
    blocked: await blockedNow(context.installation),
    installed: context.installation ? honchoInstalled(context.installation) : false,
    setup: hosts.get(context.db)?.setup ?? { state: "idle" },
  };
}

export interface HostSetupInput {
  context: Pick<Context, "db" | "installation" | "serverPort">;
  /** Turns memory on with the Honcho that answers; returns the Bots that kept built-in memory. */
  turnOn: (honcho: {
    url: string;
    adminKey: string;
    /** What that Honcho signs its keys with. */
    secret: string;
  }) => Promise<{ failed: string[] }>;
}

/** Sets Honcho up and turns memory on, telling each step; it ends with `done` or `failed`. */
async function runSetup({ context, turnOn }: HostSetupInput, tell: Listener): Promise<void> {
  const home = context.installation;
  let connecting = false;
  try {
    const blocked = await blockedNow(home);
    if (blocked || !home) return tell({ type: "failed", problem: blocked ?? "notInstalled" });
    const [serviceRow, spaces] = await Promise.all([
      readMemoryRow(context.db),
      readMemorySpaces(context.db),
    ]);
    if (serviceRow?.enabled && ownSpaces(spaces))
      return tell({ type: "failed", problem: "memoryOn" });
    const row = await ensureModelRow(context.db);
    if (!routeOf(row, "chat") || !routeOf(row, "embedding"))
      return tell({ type: "failed", problem: "noModels" });
    const honcho = await setUpHoncho(home, {
      serverPort: context.serverPort ?? 5731,
      model: { address: modelAddress(context.serverPort), key: row.key },
      step: (step) => tell({ type: "step", step }),
    });
    if (!honcho) return tell({ type: "failed", problem: "failed" });
    connecting = true;
    tell({ type: "step", step: "connect" });
    const secret = readEnvFile(honchoFiles(home).env).HONCHO_JWT_SECRET ?? "";
    const { failed } = await turnOn({ ...honcho, secret });
    tell({ type: "done", failed });
  } catch (error) {
    // @allow-console
    console.error("Setting memory up failed:", error instanceof Error ? error.message : error);
    tell({
      type: "failed",
      problem:
        error instanceof HonchoError && error.problem !== "database"
          ? error.problem
          : connecting
            ? "connect"
            : "failed",
    });
  }
}

/**
 * Starts the setup unless one runs, and yields its events from now on, starting with the step it
 * is at. A person who leaves stops only the events: the setup goes on, and `memoryHost` tells it.
 */
export async function* followSetup(
  input: HostSetupInput,
  signal: AbortSignal | undefined,
): AsyncGenerator<MemoryHostEvent> {
  const { db } = input.context;
  const host: Host = hosts.get(db) ?? { setup: { state: "idle" }, listeners: new Set() };
  hosts.set(db, host);
  const events = streamFrom<MemoryHostEvent>((listener) => {
    host.listeners.add(listener);
    if (host.setup.state === "running") listener({ type: "step", step: host.setup.step });
    else {
      const tell: Listener = (event) => {
        if (event.type === "step") host.setup = { state: "running", step: event.step };
        else if (event.type === "failed") host.setup = { state: "failed", problem: event.problem };
        else host.setup = { state: "idle" };
        for (const receive of host.listeners) receive(event);
      };
      // Marked running before the first await, so a second caller follows this setup.
      tell({ type: "step", step: "check" });
      void runSetup(input, tell);
    }
    return () => host.listeners.delete(listener);
  }, signal);
  for await (const event of events) {
    yield event;
    if (event.type !== "step") return;
  }
}
