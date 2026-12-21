import type { Database } from "@novogent/db";
import { botBinding, hermesInstallation } from "@novogent/db/schema/installations";
import type { HermesHub } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { compareVersions } from "@novogent/installer";
import { and, eq, isNull } from "drizzle-orm";

import type { Context } from "../context";
import { activeBinding, BindingError } from "./bindings";
import { bindCompanion, bindPrimary, bindingOf, installationOf, verifyTargets } from "./identity";

type Connect = (signal: AbortSignal) => Promise<HermesHub>;

/** One lifetime per company. Losing one connection never selects a different destination. */
export class CompanyHermes {
  private primary: Promise<HermesHub> | undefined;
  private readonly companions = new Map<string, HermesHub>();
  private readonly shutdown = new AbortController();
  private readonly reconnecting = new Map<string, AbortController>();
  private readonly pending = new Set<Promise<string>>();
  private closed = false;

  constructor(
    private readonly db: Database,
    private readonly connect: Connect,
  ) {}

  private async open(connect: Connect, id?: string, primary = false) {
    if (this.closed) throw new BindingError("unreachable");
    const signal = id === undefined ? this.shutdown.signal : this.reconnecting.get(id)?.signal;
    if (!signal || signal.aborted) throw new BindingError("unreachable");
    const hub = await connect(signal).catch(() => {
      throw new BindingError("unreachable");
    });
    try {
      signal.throwIfAborted();
      if (!hub.install.version || compareVersions(hub.install.version, HERMES_MIN_VERSION) < 0)
        throw new BindingError("incompatible");
      if (primary) await bindPrimary(this.db, hub);
      else await bindCompanion(this.db, hub, id === undefined ? undefined : { id, signal });
      signal.throwIfAborted();
      return hub;
    } catch (error) {
      await hub.close();
      throw error;
    }
  }

  private original() {
    this.primary ??= this.open(this.connect, undefined, true).catch((error: unknown) => {
      this.primary = undefined;
      throw error;
    });
    return this.primary;
  }

  attach(connect: Connect, id?: string): Promise<string> {
    if (this.closed) return Promise.reject(new BindingError("unreachable"));
    if (id !== undefined) {
      if (this.companions.has(id) || this.reconnecting.has(id))
        return Promise.reject(new BindingError("duplicate"));
      this.reconnecting.set(id, new AbortController());
    }
    const task = this.add(connect, id);
    this.pending.add(task);
    return task.finally(() => {
      this.pending.delete(task);
      if (id !== undefined) this.reconnecting.delete(id);
    });
  }

  private async add(connect: Connect, id?: string) {
    if (id === undefined) await this.original();
    const hub = await this.open(connect, id);
    const key = installationOf(hub);
    if (this.closed || this.reconnecting.get(key)?.signal.aborted || this.companions.has(key)) {
      await hub.close();
      throw new BindingError(this.companions.has(key) ? "duplicate" : "unreachable");
    }
    this.companions.set(key, hub);
    return key;
  }

  readonly resolve = async (botId?: string): Promise<HermesHub> => {
    if (this.closed) throw new BindingError("unreachable");
    if (botId === undefined) return this.original();
    const before = await activeBinding(this.db, botId);
    const hub = before.primary ? await this.original() : this.companions.get(before.installationId);
    if (!hub) throw new BindingError("unreachable");
    if (installationOf(hub) !== before.installationId) throw new BindingError("mismatch");
    await verifyTargets(hub);
    const current = await activeBinding(this.db, botId);
    if (this.closed || (!before.primary && this.companions.get(before.installationId) !== hub))
      throw new BindingError("unreachable");
    if (
      current.bindingId !== before.bindingId ||
      bindingOf(hub, botId).bindingId !== current.bindingId
    )
      throw new BindingError("changed");
    return hub;
  };

  async disconnect(id: string) {
    this.reconnecting.get(id)?.abort(new BindingError("unreachable"));
    const hub = this.companions.get(id);
    this.companions.delete(id);
    await hub?.close();
  }

  /** Stop new routes and reconnects before waiting for the company's workers to drain. */
  drain() {
    this.closed = true;
    this.shutdown.abort(new BindingError("unreachable"));
    for (const controller of this.reconnecting.values())
      controller.abort(new BindingError("unreachable"));
  }

  async close() {
    this.drain();
    const primary = this.primary;
    this.primary = undefined;
    await Promise.all([
      ...Array.from(this.companions.keys(), (id) => this.disconnect(id)),
      ...Array.from(this.pending, (task) => task.catch(() => undefined)),
      primary?.then(
        (hub) => hub.close(),
        () => undefined,
      ),
    ]);
  }
}

/** An aggregate requiring complete coverage fails explicitly if any enrolled home is offline. */
export async function companyHubs(context: Pick<Context, "db" | "hermes">) {
  const primary = await context.hermes();
  const members = await context.db
    .select({ id: hermesInstallation.id, target: botBinding.botId })
    .from(hermesInstallation)
    .leftJoin(
      botBinding,
      and(
        eq(botBinding.installationId, hermesInstallation.id),
        eq(botBinding.profile, "default"),
        isNull(botBinding.retiredAt),
      ),
    )
    .where(and(eq(hermesInstallation.primary, false), isNull(hermesInstallation.revokedAt)))
    .orderBy(hermesInstallation.enrolledAt, hermesInstallation.id);
  const other = await Promise.all(
    members.map(async ({ id, target }) => {
      if (!target) throw new BindingError("mismatch");
      const hub = await context.hermes(target);
      if (installationOf(hub) !== id) throw new BindingError("mismatch");
      return hub;
    }),
  );
  return [primary, ...other];
}
