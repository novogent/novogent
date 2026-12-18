import type { Database } from "@novogent/db";
import { serverSetting, type KeepAwakeMode } from "@novogent/db/schema/server";
import { hermesStatus, type HermesHub } from "@novogent/hermes";
import { keepAwakeApplies, wakefulness, type Wakefulness } from "@novogent/installer/keep-awake";
import { eq } from "drizzle-orm";

// Hermes offers no sleep prevention of its own for a server (its desktop app holds Electron's), so
// the Novogent server holds the operating system's: while a Bot works it asks Hermes's status
// whether a turn is in flight on the gateway, which counts every Bot it serves, routines included.

const SERVER = "server";
const DEFAULT_MODE: KeepAwakeMode = "working";
/** How often "while Bots work" asks Hermes; an idle timer is minutes long, so a start is caught. */
const WORKING_POLL_MS = 15_000;

export async function readKeepAwake(db: Database): Promise<KeepAwakeMode> {
  const [row] = await db
    .select({ keepAwake: serverSetting.keepAwake })
    .from(serverSetting)
    .where(eq(serverSetting.id, SERVER))
    .limit(1);
  return row?.keepAwake ?? DEFAULT_MODE;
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

/** The server's one hold on its computer, following the owner's choice and the Bots' work. */
class KeepAwakeDesk {
  private mode: KeepAwakeMode = DEFAULT_MODE;
  private running = false;
  private timer: NodeJS.Timeout | null = null;
  /** Each pass's number; a pass that a newer one overtook drops its answer. */
  private pass = 0;

  constructor(
    private readonly db: Database,
    private readonly hermes: () => Promise<HermesHub>,
    private readonly hold: Wakefulness,
    private readonly applies: boolean,
  ) {}

  /** Starts following the choice; in a container the computer is not this server's to hold. */
  async start(): Promise<void> {
    if (!this.applies) return;
    this.running = true;
    await this.refresh();
  }

  /** Reads the choice again and applies it now, as after the owner changed it. */
  async refresh(): Promise<void> {
    this.mode = await readKeepAwake(this.db);
    await this.apply();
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

  private async apply(): Promise<void> {
    const pass = ++this.pass;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.running) return;
    if (this.mode !== "working") {
      this.hold.set(this.mode === "always");
      return;
    }
    const working = await this.working();
    if (pass !== this.pass) return;
    this.hold.set(working);
    this.timer = setTimeout(() => void this.apply(), WORKING_POLL_MS);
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
  options: { log?: (line: string) => void; hold?: Wakefulness; applies?: boolean } = {},
): KeepAwakeDesk {
  let desk = desks.get(db);
  if (!desk) {
    desk = new KeepAwakeDesk(
      db,
      hermes,
      options.hold ?? wakefulness({ log: options.log }),
      options.applies ?? keepAwakeApplies(),
    );
    desks.set(db, desk);
  }
  return desk;
}

/** The choice, whether it applies on this computer, and whether the server holds it awake now. */
export async function keepAwakeState(
  db: Database,
  hermes: () => Promise<HermesHub>,
): Promise<{ mode: KeepAwakeMode; applies: boolean; holding: boolean }> {
  return {
    mode: await readKeepAwake(db),
    applies: keepAwakeApplies(),
    holding: keepAwakeDesk(db, hermes).holding(),
  };
}
