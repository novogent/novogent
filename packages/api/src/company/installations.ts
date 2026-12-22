import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { botBinding, hermesInstallation, hermesPeer } from "@novogent/db/schema/installations";
import type { HermesHub } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { compareVersions } from "@novogent/installer";
import { and, eq, isNotNull, isNull, or } from "drizzle-orm";

import { toBot } from "../bot-record";
import { logUntested } from "../hermes-compatibility";
import type { Bot, BusyInput } from "../schemas/bots";
import { Enrollment } from "./enrollment";
import type { RemoteHome } from "./remote";
import type { Context } from "../context";
import { activeBinding, BindingError, savedRoster, type BoundProfile } from "./bindings";
import {
  bindCompanion,
  bindPrimary,
  bindingOf,
  directoryOf,
  discoverBots,
  installationOf,
  verifyTargets,
} from "./identity";

// Only a startup pass may address a linked home before it is in the public directory.
type Candidate = { id: string; home: RemoteHome };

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
  private readonly changes = new Set<() => void>();

  followConnections(listener: () => void) {
    this.changes.add(listener);
    return () => this.changes.delete(listener);
  }

  private changed() {
    if (!this.closed) for (const listener of this.changes) listener();
  }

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
      void logUntested(hub);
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

  async attachRemote(
    home: RemoteHome,
    id?: string,
    admit?: (bots: BoundProfile[]) => Promise<void>,
  ) {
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
        if (admit) await admit(roster.bots);
        signal.throwIfAborted();
        this.remotes.set(key, home);
        home.signal.addEventListener(
          "abort",
          () => {
            if (this.remotes.get(key) === home) {
              this.remotes.delete(key);
              this.changed();
            }
          },
          { once: true },
        );
        this.changed();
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
    this.changed();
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
    const target = (await verifyTargets(hub)).find((bot) => bot.botId === botId);
    // A Bot whose profile is being renamed answers again under its new name in a few seconds.
    if (target && (await hub.settled(target.profile.name))) await discoverBots(hub);
    const current = await activeBinding(this.db, botId);
    if (this.closed || (!before.primary && this.companions.get(before.installationId) !== hub))
      throw new BindingError("unreachable");
    if (
      current.installationId !== before.installationId ||
      bindingOf(hub, botId).bindingId !== current.bindingId
    )
      throw new BindingError("changed");
    return hub;
  };

  private remote(id: string, candidate?: Candidate) {
    if (candidate?.id === id && !candidate.home.signal.aborted) return candidate.home;
    return this.remotes.get(id);
  }

  async remoteBinding(botId: string, candidate?: Candidate) {
    if (!candidate && !this.remotes.size) return null;
    const binding = await activeBinding(this.db, botId);
    const home = this.remote(binding.installationId, candidate);
    if (!home) return null;
    const { bots } = await directoryOf(this.db).refresh(binding.installationId, home, home.signal);
    if (this.closed || this.remote(binding.installationId, candidate) !== home)
      throw new BindingError("unreachable");
    // The read above may have found the profile renamed, which gives the same Bot a new binding.
    const bot = bots.find((candidate) => candidate.botId === botId);
    if (!bot) throw new BindingError("changed");
    const verify = async (): Promise<BoundProfile> => {
      const current = await this.remoteBinding(botId, candidate);
      if (current?.home !== home || current.bot.bindingId !== bot.bindingId)
        throw new BindingError("changed");
      return current.bot;
    };
    return { bot, home, verify };
  }

  /** Only the trusted company layer can publish to a verified connection. */
  destination(id: string, candidate?: Candidate) {
    return this.remote(id, candidate) ?? this.companions.get(id);
  }

  async remoteRoster(id: string, candidate?: Candidate) {
    const home = this.remote(id, candidate);
    if (!home) return null;
    const { bots } = await directoryOf(this.db).refresh(id, home, home.signal);
    if (this.closed || this.remote(id, candidate) !== home) throw new BindingError("unreachable");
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
    if (this.companions.delete(id)) this.changed();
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

export type CompanySource = Pick<Context, "db" | "hermes" | "installations" | "frameKey"> & {
  candidate?: Candidate;
};

export async function rosterReaders(context: CompanySource) {
  const opening = context.hermes().then(
    (hub) => ({ hub }),
    (error: unknown) => ({ error }),
  );
  let members = await companyHomes(context.db, context.candidate);
  // Only the very first connection has to enroll before the company can name its primary.
  if (!members.length) {
    await opening;
    members = await companyHomes(context.db, context.candidate);
  }
  const main = members.find((home) => home.primary);
  return [
    {
      id: main?.id,
      label: null,
      primary: true,
      read: async () => {
        const primary = await opening;
        if ("error" in primary) throw primary.error;
        if (main && installationOf(primary.hub) !== main.id) throw new BindingError("mismatch");
        return { home: primary.hub, bots: await verifyTargets(primary.hub) };
      },
    },
    ...members
      .filter((home) => !home.primary)
      .map(({ id, target, label }) => ({
        id,
        label,
        primary: false,
        read: async () => {
          const remote = await context.installations?.remoteRoster(id, context.candidate);
          if (remote) return remote;
          if (!target) throw new BindingError("mismatch");
          const hub = await context.hermes(target);
          if (installationOf(hub) !== id) throw new BindingError("mismatch");
          return { home: hub, bots: await verifyTargets(hub) };
        },
      })),
  ];
}

export function companyHomes(db: Database, candidate?: Candidate) {
  return db
    .select({
      id: hermesInstallation.id,
      primary: hermesInstallation.primary,
      identity: hermesInstallation.identity,
      label: hermesPeer.label,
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
        or(
          isNull(hermesPeer.installationId),
          isNotNull(hermesPeer.admittedAt),
          candidate
            ? and(
                eq(hermesPeer.installationId, candidate.id),
                eq(hermesPeer.paused, false),
                eq(hermesInstallation.identity, candidate.home.session.installation),
              )
            : undefined,
        ),
      ),
    )
    .orderBy(hermesInstallation.enrolledAt, hermesInstallation.id);
}

/** Resolve an installation-wide action through its default profile, without guessing by name. */
export async function selectedHome(source: CompanySource, home: string) {
  if (home === "primary") {
    const hub = await source.hermes();
    return {
      kind: "local" as const,
      hub,
      verify: async () => {
        if ((await source.hermes()) !== hub) throw new BindingError("changed");
      },
    };
  }
  const member = (await companyHomes(source.db)).find((row) => !row.primary && row.id === home);
  const target = member?.target;
  if (!target) throw new BindingError("unknown");
  const remote = await source.installations?.remoteBinding(target);
  if (remote) {
    if (remote.bot.installationId !== home || remote.bot.profile.name !== "default")
      throw new BindingError("mismatch");
    return { kind: "remote" as const, ...remote };
  }
  const hub = await source.hermes(target);
  if (installationOf(hub) !== home) throw new BindingError("mismatch");
  return {
    kind: "local" as const,
    hub,
    verify: async () => {
      if ((await source.hermes(target)) !== hub || installationOf(hub) !== home)
        throw new BindingError("changed");
    },
  };
}

export type RosterReader = Awaited<ReturnType<typeof rosterReaders>>[number];

export function machineFor(
  { id, label, primary }: Pick<RosterReader, "id" | "label" | "primary">,
  state: NonNullable<Bot["machine"]>["state"],
  lastSeenAt: number | null,
) {
  return id ? { id, label, primary, state, lastSeenAt } : undefined;
}

// Only the first healthy home gates a display read. The live feed supplies later results.
// A transfer or a readiness check still uses companyBots, which requires complete coverage.
export async function visibleBots(context: CompanySource): Promise<Bot[]> {
  const sources = await rosterReaders(context);
  const results = new Map<RosterReader, Bot[] | null>();
  const first = Promise.withResolvers<void>();
  let next = 0;
  async function visit() {
    for (;;) {
      const reader = sources[next++];
      if (!reader) return;
      try {
        const { bots } = await reader.read();
        results.set(reader, bots.map(toBot));
        first.resolve();
      } catch {
        results.set(reader, null);
      }
    }
  }
  const done = Promise.all(Array.from({ length: Math.min(sources.length, 5) }, visit));
  await Promise.race([first.promise, done]);
  const known = await Promise.all(
    sources.map((source) =>
      source.id && !results.get(source) ? savedRoster(context.db, source.id) : null,
    ),
  );
  const roster = sources.flatMap((reader, index) => {
    const saved = known[index];
    const current = results.get(reader);
    const bots = current ?? saved?.bots.map(toBot) ?? [];
    const disconnected =
      !reader.primary &&
      reader.id &&
      context.installations &&
      !context.installations.destination(reader.id);
    const state = disconnected || current === null ? "offline" : current ? "online" : "checking";
    if (sources.length === 1 && current) return current;
    const machine = machineFor(
      reader,
      state,
      current ? Date.now() : (saved?.recordedAt.getTime() ?? null),
    );
    return bots.map((bot) => ({ ...bot, machine }));
  });
  if (!roster.length && ![...results.values()].some(Boolean)) throw new BindingError("unreachable");
  return roster;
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
