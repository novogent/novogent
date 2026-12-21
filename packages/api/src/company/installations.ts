import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { botBinding, hermesInstallation, hermesPeer } from "@novogent/db/schema/installations";
import type { HermesHub } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { compareVersions } from "@novogent/installer";
import { and, eq, isNotNull, isNull, or } from "drizzle-orm";

import { toBot } from "../bot-record";
import type { BusyInput } from "../schemas/bots";
import { Enrollment } from "./enrollment";
import type { RemoteHome } from "./remote";
import type { Context } from "../context";
import { activeBinding, BindingError, savedRoster } from "./bindings";
import {
  bindCompanion,
  bindPrimary,
  bindingOf,
  directoryOf,
  installationOf,
  verifyTargets,
} from "./identity";

type Connect = (signal: AbortSignal) => Promise<HermesHub>;

/** One lifetime per company. Losing one connection never selects a different destination. */
export class CompanyHermes {
  private primary: Promise<HermesHub> | undefined;
  private readonly remotes = new Map<string, RemoteHome>();
  private readonly unconfirmed = new Map<string, { operation: string; mode: BusyInput }>();
  private readonly writing = new Set<string>();
  private readonly companions = new Map<string, HermesHub>();
  private readonly shutdown = new AbortController();
  private readonly reconnecting = new Map<string, AbortController>();
  private readonly pending = new Set<Promise<string>>();
  private closed = false;
  readonly enrollment: Enrollment;

  constructor(
    private readonly db: Database,
    private readonly connect: Connect,
  ) {
    this.enrollment = new Enrollment(db, this);
  }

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
    return this.reserve(() => this.add(connect, id), id);
  }

  async attachRemote(home: RemoteHome, id?: string) {
    try {
      return await this.reserve(async () => {
        await this.original();
        const signal = AbortSignal.any([
          home.signal,
          this.shutdown.signal,
          ...(id === undefined ? [] : [this.reconnecting.get(id)?.signal ?? AbortSignal.abort()]),
        ]);
        signal.throwIfAborted();
        const directory = directoryOf(this.db);
        const roster =
          id === undefined
            ? await directory.enroll(home, signal)
            : await directory.refresh(id, home, signal);
        signal.throwIfAborted();
        const key = roster.installationId;
        this.remotes.set(key, home);
        home.signal.addEventListener(
          "abort",
          () => {
            if (this.remotes.get(key) === home) this.remotes.delete(key);
          },
          { once: true },
        );
        return key;
      }, id);
    } catch (error) {
      if (![...this.remotes.values()].includes(home)) home.close();
      throw error;
    }
  }

  private reserve(start: () => Promise<string>, id?: string) {
    if (this.closed) return Promise.reject(new BindingError("unreachable"));
    if (id !== undefined) {
      if (this.companions.has(id) || this.remotes.has(id) || this.reconnecting.has(id))
        return Promise.reject(new BindingError("duplicate"));
      this.reconnecting.set(id, new AbortController());
    }
    const task = start();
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
    if (!hub && this.remotes.has(before.installationId)) throw new BindingError("unsupported");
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

  async remoteBinding(botId: string) {
    if (!this.remotes.size) return null;
    const binding = await activeBinding(this.db, botId);
    const home = this.remotes.get(binding.installationId);
    if (!home) return null;
    const { bots } = await directoryOf(this.db).refresh(binding.installationId, home, home.signal);
    if (this.closed || this.remotes.get(binding.installationId) !== home)
      throw new BindingError("unreachable");
    const bot = bots.find(
      (candidate) => candidate.botId === botId && candidate.bindingId === binding.bindingId,
    );
    if (!bot) throw new BindingError("changed");
    return { bot, home };
  }

  /** Only the trusted company layer can publish to a verified connection. */
  destination(id: string) {
    return this.remotes.get(id) ?? this.companions.get(id);
  }

  async remoteRoster(id: string) {
    const home = this.remotes.get(id);
    if (!home) return null;
    const { bots } = await directoryOf(this.db).refresh(id, home, home.signal);
    if (this.closed || this.remotes.get(id) !== home) throw new BindingError("unreachable");
    return { home, bots };
  }

  /** A dropped write remains unresolved until the same home supplies its receipt or current value. */
  async setRemoteBusyInput(botId: string, mode: BusyInput, signal?: AbortSignal) {
    if (!this.remotes.size) return false;
    const { installationId } = await activeBinding(this.db, botId);
    const home = this.remotes.get(installationId);
    if (!home) return false;
    if (this.closed || this.writing.has(botId)) throw new BindingError("unreachable");
    this.writing.add(botId);
    try {
      await directoryOf(this.db).run(
        botId,
        async (id) => (this.remotes.get(id) === home ? home : null),
        async (remote, bot) => {
          const pending = this.unconfirmed.get(bot.bindingId);
          if (pending) {
            const saved = await remote.receipt(bot, pending.operation, signal);
            const actual = await remote.readBusyInput(bot, signal);
            if ((saved !== null && saved !== pending.mode) || actual !== pending.mode)
              throw new BindingError("changed");
            this.unconfirmed.delete(bot.bindingId);
            if (actual === mode) return;
          }
          if (signal?.aborted || remote.signal.aborted) throw new BindingError("unreachable");
          const operation = randomUUID();
          this.unconfirmed.set(bot.bindingId, { operation, mode });
          try {
            await remote.setBusyInput(bot, mode, operation, signal);
          } catch (error) {
            if (error instanceof BindingError && error.reason === "unsupported")
              this.unconfirmed.delete(bot.bindingId);
            throw error;
          }
          this.unconfirmed.delete(bot.bindingId);
        },
        home.signal,
      );
      if (this.closed || this.remotes.get(installationId) !== home)
        throw new BindingError("unreachable");
      return true;
    } finally {
      this.writing.delete(botId);
    }
  }

  async disconnect(id: string) {
    this.remotes.get(id)?.close();
    this.reconnecting.get(id)?.abort(new BindingError("unreachable"));
    const hub = this.companions.get(id);
    this.companions.delete(id);
    await hub?.close();
  }

  /** Stop new routes and reconnects before waiting for the company's workers to drain. */
  drain() {
    this.closed = true;
    this.enrollment.close();
    this.shutdown.abort(new BindingError("unreachable"));
    for (const home of this.remotes.values()) home.close();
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

export type CompanySource = Pick<Context, "db" | "hermes" | "installations">;

async function rosterReaders(context: CompanySource) {
  // The first resolution enrolls the primary. Keep its failure scoped to its own reader.
  const primary = await context.hermes().then(
    (hub) => ({ hub }),
    (error: unknown) => ({ error }),
  );
  const members = await companyHomes(context.db);
  const readPrimary = async () => {
    if ("error" in primary) throw primary.error;
    return { home: primary.hub, bots: await verifyTargets(primary.hub) };
  };
  return [
    { id: members.find((home) => home.primary)?.id, primary: true, read: readPrimary },
    ...members
      .filter((home) => !home.primary)
      .map(({ id, target }) => ({
        id,
        primary: false,
        read: async () => {
          const remote = await context.installations?.remoteRoster(id);
          if (remote) return remote;
          if (!target) throw new BindingError("mismatch");
          const hub = await context.hermes(target);
          if (installationOf(hub) !== id) throw new BindingError("mismatch");
          return { home: hub, bots: await verifyTargets(hub) };
        },
      })),
  ];
}

export function companyHomes(db: Database) {
  return db
    .select({
      id: hermesInstallation.id,
      primary: hermesInstallation.primary,
      identity: hermesInstallation.identity,
      target: botBinding.botId,
    })
    .from(hermesInstallation)
    .leftJoin(
      botBinding,
      and(
        eq(botBinding.installationId, hermesInstallation.id),
        eq(botBinding.profile, "default"),
        isNull(botBinding.retiredAt),
      ),
    )
    .leftJoin(hermesPeer, eq(hermesPeer.installationId, hermesInstallation.id))
    .where(
      and(
        isNull(hermesInstallation.revokedAt),
        or(isNull(hermesPeer.installationId), isNotNull(hermesPeer.admittedAt)),
      ),
    )
    .orderBy(hermesInstallation.enrolledAt, hermesInstallation.id);
}

/** An aggregate requiring complete coverage fails explicitly if any enrolled home is offline. */
export async function companyBots(context: CompanySource) {
  const sources = await rosterReaders(context);
  const rosters = await Promise.all(sources.map((source) => source.read()));
  return rosters.flatMap(({ bots }) => bots.map(toBot));
}

/** A missing roster cannot delete company members. Never use a saved entry to execute a call. */
export async function directoryParts(context: CompanySource) {
  const sources = await rosterReaders(context);
  return Promise.all(
    sources.map(async ({ id, primary, read }) => {
      try {
        const source = await read();
        return { id, primary, source, bots: source.bots.map(toBot), current: true, complete: true };
      } catch {
        const known = id ? await savedRoster(context.db, id) : null;
        return {
          id,
          primary,
          source: null,
          bots: known?.bots.map(toBot) ?? [],
          current: false,
          complete: known !== null,
        };
      }
    }),
  );
}

export async function companyDirectory(context: CompanySource) {
  const rosters = await directoryParts(context);
  return {
    bots: rosters.flatMap((part) => part.bots),
    current: rosters.every((part) => part.current),
    complete: rosters.every((part) => part.complete),
  };
}
