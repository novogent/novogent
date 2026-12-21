import type { Database } from "@novogent/db";
import { serverSetting, type KeepAwakeMode } from "@novogent/db/schema/server";
import { hermesStatus, type HermesHub } from "@novogent/hermes";
import { keepAwakeApplies, wakefulness, type Wakefulness } from "@novogent/installer/keep-awake";
import { eq } from "drizzle-orm";

import type { KeepAwake } from "./schemas/health";

// Hermes offers no sleep prevention of its own for a server (its desktop app holds Electron's), so
// the Novogent server holds the operating system's: while a Bot works it asks Hermes's status
// whether a turn is in flight on the gateway, which counts every Bot it serves, routines included.

const SERVER = "server";
export const DEFAULT_KEEP_AWAKE_MODE: KeepAwakeMode = "working";
/** How often "while Bots work" asks Hermes; an idle timer is minutes long, so a start is caught. */
const WORKING_POLL_MS = 15_000;

export async function readKeepAwake(db: Database): Promise<KeepAwakeMode> {
  const [row] = await db
    .select({ keepAwake: serverSetting.keepAwake })
    .from(serverSetting)
    .where(eq(serverSetting.id, SERVER))
    .limit(1);
  return row?.keepAwake ?? DEFAULT_KEEP_AWAKE_MODE;
}

export async function writeKeepAwake(
  db: Database,
  mode: KeepAwakeMode,
  by: string | null,
): Promise<void> {
  await db
    .insert(serverSetting)
    .values({ id: SERVER, keepAwake: mode, updatedBy: by })
    .onConflictDoUpdate({ target: serverSetting.id, set: { keepAwake: mode, updatedBy: by } });
}

export interface KeepAwakeOptions {
  log?: (line: string) => void;
  hold?: Wakefulness;
  applies?: boolean;
}

/** One machine's hold. Only its local gateway and saved choice can change it. */
export class KeepAwakeDesk {
  private readonly hold: Wakefulness;
  private readonly applies: boolean;
  private running = false;
  private timer: NodeJS.Timeout | null = null;
  /** Each pass's number; a pass that a newer one overtook drops its answer. */
  private pass = 0;

  constructor(
    private readonly readMode: () => Promise<KeepAwakeMode>,
    private readonly hermes: () => Promise<HermesHub>,
    options: KeepAwakeOptions,
  ) {
    this.hold = options.hold ?? wakefulness({ log: options.log });
    this.applies = options.applies ?? keepAwakeApplies();
  }

  /** Starts following the choice; in a container the computer is not this server's to hold. */
  async start(): Promise<void> {
    if (!this.applies || this.running) return;
    this.running = true;
    await this.refresh();
  }

  /** Reads the choice again and applies it now, as after the owner changed it. */
  async refresh(): Promise<void> {
    if (!this.running) return;
    const pass = ++this.pass;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const mode = await this.readMode().catch((error: unknown) => {
      if (pass === this.pass) this.hold.set(false);
      throw error;
    });
    if (pass !== this.pass) return;
    if (mode === "working") await this.poll(pass);
    else this.hold.set(mode === "always");
  }

  stop(): void {
    this.running = false;
    this.pass += 1;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.hold.set(false);
  }

  holding(): boolean {
    return this.hold.holding();
  }

  async state(): Promise<KeepAwake> {
    return { mode: await this.readMode(), applies: this.applies, holding: this.holding() };
  }

  private async poll(pass: number): Promise<void> {
    const working = await this.working();
    if (pass !== this.pass) return;
    this.hold.set(working);
    this.timer = setTimeout(() => void this.poll(pass), WORKING_POLL_MS);
    this.timer.unref();
  }

  /** Whether a turn is in flight; a Hermes that cannot be asked holds nothing awake. */
  private async working(): Promise<boolean> {
    try {
      return (await hermesStatus.readStatus(await this.hermes())).gateway_busy === true;
    } catch {
      return false;
    }
  }
}

const desks = new WeakMap<Database, KeepAwakeDesk>();

/** The server's keep-awake desk for this database; one per server, started by the server. */
export function keepAwakeDesk(
  db: Database,
  hermes: () => Promise<HermesHub>,
  options: KeepAwakeOptions = {},
): KeepAwakeDesk {
  let desk = desks.get(db);
  if (!desk) {
    desk = new KeepAwakeDesk(() => readKeepAwake(db), hermes, options);
    desks.set(db, desk);
  }
  return desk;
}

/** The choice, whether it applies on this computer, and whether the server holds it awake now. */
export async function keepAwakeState(
  db: Database,
  hermes: () => Promise<HermesHub>,
): Promise<KeepAwake> {
  return keepAwakeDesk(db, hermes).state();
}
