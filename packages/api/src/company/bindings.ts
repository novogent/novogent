import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { grantSoleOwner } from "@novogent/auth/bot-access";
import { newBotId, UNBOUND_BOT } from "@novogent/db/binding-schema";
import {
  botBinding,
  hermesDirectory,
  hermesInstallation,
  hermesPeer,
} from "@novogent/db/schema/installations";
import { trash } from "@novogent/db/schema/trash";
import type { DiscoveredHome, HermesHub, HermesProfile } from "@novogent/hermes";
import { and, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";

import { z } from "zod";

import { publicProfile } from "./presentation";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import type { Tx } from "@novogent/db/audit";

type Installation = typeof hermesInstallation.$inferSelect;
type Discovery = Pick<HermesHub, "discover">;

export interface BoundProfile {
  /** The current interval, replaced on a proven rename even though the Bot ID stays the same. */
  bindingId: string;
  botId: string;
  installationId: string;
  main: boolean;
  profile: HermesProfile;
  proof: string;
}

export class BindingError extends Error {
  constructor(
    readonly reason:
      | "unknown"
      | "removed"
      | "unreachable"
      | "mismatch"
      | "duplicate"
      | "changed"
      | "unbound"
      | "unsupported"
      | "incompatible",
  ) {
    super(`Bot binding ${reason}`);
  }
}

type Destination = { kind: "primary" } | { kind: "enroll" } | { kind: "known"; id: string };

async function installation(tx: Tx, target: Destination, identity: string): Promise<Installation> {
  const active = await tx
    .select()
    .from(hermesInstallation)
    .where(isNull(hermesInstallation.revokedAt));
  const primary = active.find((row) => row.primary);
  if (target.kind === "known" || (target.kind === "primary" && primary)) {
    const current = target.kind === "known" ? active.find((row) => row.id === target.id) : primary;
    if (!current) throw new BindingError("removed");
    if (current.identity !== identity) throw new BindingError("mismatch");
    return current;
  }
  if (target.kind === "enroll" && !primary) throw new BindingError("unknown");
  if (active.some((row) => row.identity === identity)) throw new BindingError("duplicate");
  if (target.kind === "primary" && (await tx.get(UNBOUND_BOT))) throw new BindingError("unbound");
  const [created] = await tx
    .insert(hermesInstallation)
    .values({
      id: randomUUID(),
      identity,
      primary: target.kind === "primary",
    })
    .returning();
  if (!created) throw new Error("Hermes installation was not recorded");
  return created;
}

/** A paired home has an identity before it has permission to contribute Bots. */
export async function registerPeer(tx: Tx, identity: string) {
  return installation(tx, { kind: "enroll" }, identity);
}

const savedMembers = z.array(z.strictObject({ bindingId: z.uuid(), profile: publicProfile }));

function publicMembers(bots: BoundProfile[]) {
  return bots.map(({ bindingId, profile }) => ({
    bindingId,
    profile: publicProfile.parse(profile),
  }));
}

/** The saved presentation is for display only. Membership and the main Bot come from active bindings. */
export async function savedRoster(db: Database, id: string) {
  const [directory] = await db
    .select()
    .from(hermesDirectory)
    .where(eq(hermesDirectory.installationId, id));
  if (!directory) return null;
  const rows = await db
    .select({
      id: botBinding.id,
      botId: botBinding.botId,
      profile: botBinding.profile,
      main: botBinding.main,
    })
    .from(botBinding)
    .innerJoin(hermesInstallation, eq(hermesInstallation.id, botBinding.installationId))
    .leftJoin(hermesPeer, eq(hermesPeer.installationId, hermesInstallation.id))
    .where(
      and(
        eq(botBinding.installationId, id),
        isNull(botBinding.retiredAt),
        isNull(hermesInstallation.revokedAt),
        or(isNull(hermesPeer.installationId), isNotNull(hermesPeer.admittedAt)),
      ),
    );
  if (!rows.length) return null;
  const bindings = new Map(rows.map((row) => [row.id, row]));
  const members = savedMembers.safeParse(directory.members);
  if (!members.success || members.data.length !== bindings.size) return null;
  const bots: Pick<BoundProfile, "botId" | "profile" | "main">[] = [];
  for (const { bindingId, profile } of members.data) {
    const row = bindings.get(bindingId);
    if (!row || row.profile !== profile.name) return null;
    bindings.delete(bindingId);
    bots.push({ botId: row.botId, main: row.main, profile });
  }
  return { bots, recordedAt: directory.recordedAt };
}

/** All old intervals close before any new one opens, including a rename followed by name reuse. */
async function reconcile(tx: Tx, home: Installation, roster: DiscoveredHome) {
  const current = await tx
    .select()
    .from(botBinding)
    .where(and(eq(botBinding.installationId, home.id), isNull(botBinding.retiredAt)));
  const byProof = new Map(current.map((row) => [row.proof, row]));
  const retained = new Set<string>();
  const next: (typeof botBinding.$inferInsert)[] = [];
  const now = new Date();
  const bots = roster.profiles.map(({ profile, proof, previousNames }): BoundProfile => {
    const old = byProof.get(proof);
    const main = home.primary && profile.name === "default";
    const sameName = old?.profile === profile.name;
    const continuing = old && (sameName || previousNames.includes(old.profile));
    const botId = continuing ? old.botId : newBotId();
    const bindingId = old && sameName ? old.id : randomUUID();
    if (old && sameName) retained.add(old.id);
    else
      next.push({
        id: bindingId,
        botId,
        installationId: home.id,
        profile: profile.name,
        proof,
        main,
        boundAt: now,
      });
    return { bindingId, botId, installationId: home.id, profile, proof, main };
  });
  const retired = current.filter((row) => !retained.has(row.id));
  // A replaced root requires explicit recovery, even if a copy carries the old install_id.
  if (
    retired.some((row) => row.profile === "default") ||
    !bots.some((bot) => bot.profile.name === "default")
  )
    throw new BindingError("mismatch");
  if (retired.length) {
    await tx
      .update(botBinding)
      .set({ retiredAt: now })
      .where(
        inArray(
          botBinding.id,
          retired.map((row) => row.id),
        ),
      );
  }
  if (next.length) await tx.insert(botBinding).values(next);
  const view = { members: publicMembers(bots), recordedAt: now };
  await tx
    .insert(hermesDirectory)
    .values({ installationId: home.id, ...view })
    .onConflictDoUpdate({ target: hermesDirectory.installationId, set: view });
  return { installationId: home.id, bots };
}

/** Company-only records can be edited offline, but never against a retired or unknown Bot. */
export async function activeBinding(reader: Pick<Database, "select">, botId: string) {
  if (!COMPANY_BOT_ID.test(botId)) throw new BindingError("unknown");
  const rows = await reader
    .select({
      installationId: botBinding.installationId,
      bindingId: botBinding.id,
      primary: hermesInstallation.primary,
      retiredAt: botBinding.retiredAt,
      revokedAt: hermesInstallation.revokedAt,
    })
    .from(botBinding)
    .innerJoin(hermesInstallation, eq(botBinding.installationId, hermesInstallation.id))
    .where(eq(botBinding.botId, botId));
  if (!rows.length) throw new BindingError("unknown");
  const active = rows.find((row) => !row.retiredAt && !row.revokedAt);
  if (!active) throw new BindingError("removed");
  return active;
}

type TrashedBot = typeof trash.$inferSelect;

/** One per company. Slow gateways never hold SQLite's write lock or delay another home's reads. */
export class BotDirectory {
  private readonly reads = new Map<string, Promise<unknown>>();
  private writing: Promise<unknown> = Promise.resolve();

  constructor(private readonly db: Database) {}

  primary(hub: Discovery) {
    return this.discover({ kind: "primary" }, hub);
  }

  enroll(hub: Discovery, signal?: AbortSignal) {
    return this.discover({ kind: "enroll" }, hub, "enroll", signal);
  }

  async refresh(id: string, hub: Discovery, reconnect?: AbortSignal) {
    const [existing] = await this.db
      .select({ primary: hermesInstallation.primary })
      .from(hermesInstallation)
      .where(and(eq(hermesInstallation.id, id), isNull(hermesInstallation.revokedAt)));
    if (!existing) throw new BindingError("removed");
    if (reconnect && existing.primary) throw new BindingError("mismatch");
    return this.discover({ kind: "known", id }, hub, existing.primary ? "primary" : id, reconnect);
  }

  /** Runs `work` after every write asked for before it, and before every later one. */
  private inOrder<T>(work: () => Promise<T>): Promise<T> {
    const pending = this.writing.then(work, work);
    this.writing = pending.then(
      () => undefined,
      () => undefined,
    );
    return pending;
  }

  /**
   * Takes a Bot out of the company and keeps it to be restored. Hermes goes on listing its profile,
   * which every later read leaves out by the proof recorded here.
   */
  putAway(botId: string, given: { name: string; deletedBy: string | null }): Promise<TrashedBot> {
    return this.inOrder(() =>
      this.db.transaction(
        async (tx) => {
          const [bound] = await tx
            .select()
            .from(botBinding)
            .where(and(eq(botBinding.botId, botId), isNull(botBinding.retiredAt)));
          if (!bound) throw new BindingError("removed");
          if (bound.main || bound.profile === "default") throw new BindingError("mismatch");
          const now = new Date();
          const { installationId, profile, proof } = bound;
          const [row] = await tx
            .insert(trash)
            .values({
              id: randomUUID(),
              kind: "bot",
              botId,
              installationId,
              profile,
              proof,
              deletedAt: now,
              ...given,
            })
            .returning();
          if (!row) throw new Error("The deleted Bot was not recorded");
          await tx.update(botBinding).set({ retiredAt: now }).where(eq(botBinding.id, bound.id));
          return row;
        },
        { behavior: "immediate" },
      ),
    );
  }

  /** Gives a deleted Bot its place in the company again, under the Bot ID it had. */
  bringBack({ id, botId, installationId, profile, proof }: TrashedBot): Promise<void> {
    return this.inOrder(() =>
      this.db.transaction(
        async (tx) => {
          if (!installationId || !profile || !proof) throw new BindingError("mismatch");
          const [home] = await tx
            .select({ id: hermesInstallation.id })
            .from(hermesInstallation)
            .where(
              and(eq(hermesInstallation.id, installationId), isNull(hermesInstallation.revokedAt)),
            );
          if (!home) throw new BindingError("removed");
          const [row] = await tx.delete(trash).where(eq(trash.id, id)).returning();
          if (!row) throw new BindingError("changed");
          await tx.insert(botBinding).values({
            id: randomUUID(),
            botId,
            installationId,
            profile,
            proof,
            main: false,
            boundAt: new Date(),
          });
        },
        { behavior: "immediate" },
      ),
    );
  }

  /** The roster without the deleted Bots Hermes still keeps. */
  private async withoutDeleted(roster: DiscoveredHome): Promise<DiscoveredHome> {
    const rows = await this.db
      .select({ proof: trash.proof })
      .from(trash)
      .innerJoin(hermesInstallation, eq(hermesInstallation.id, trash.installationId))
      .where(and(eq(trash.kind, "bot"), eq(hermesInstallation.identity, roster.identity)));
    if (!rows.length) return roster;
    const deleted = new Set(rows.map((row) => row.proof));
    return {
      ...roster,
      profiles: roster.profiles.filter(({ proof }) => !deleted.has(proof)),
    };
  }

  /** A background roster read must never contend with a company edit for SQLite's write lock. */
  private async unchanged(id: string, roster: DiscoveredHome) {
    const rows = await this.db
      .select({ binding: botBinding, identity: hermesInstallation.identity })
      .from(botBinding)
      .innerJoin(hermesInstallation, eq(botBinding.installationId, hermesInstallation.id))
      .where(
        and(
          eq(botBinding.installationId, id),
          isNull(botBinding.retiredAt),
          isNull(hermesInstallation.revokedAt),
        ),
      );
    if (rows.length !== roster.profiles.length || rows[0]?.identity !== roster.identity) return;
    const byName = new Map(rows.map(({ binding }) => [binding.profile, binding]));
    const bots: BoundProfile[] = [];
    for (const { profile, proof } of roster.profiles) {
      const row = byName.get(profile.name);
      if (!row || row.proof !== proof) return;
      byName.delete(profile.name);
      bots.push({
        bindingId: row.id,
        proof,
        botId: row.botId,
        installationId: id,
        profile,
        main: row.main,
      });
    }
    const [saved] = await this.db
      .select({ members: hermesDirectory.members })
      .from(hermesDirectory)
      .where(eq(hermesDirectory.installationId, id));
    if (!saved || JSON.stringify(saved.members) !== JSON.stringify(publicMembers(bots))) return;
    return { installationId: id, bots };
  }

  private async discover(
    target: Destination,
    hub: Discovery,
    key: string = target.kind,
    signal?: AbortSignal,
  ) {
    const previous = this.reads.get(key);
    const run = async () => {
      signal?.throwIfAborted();
      const prior =
        target.kind === "enroll"
          ? []
          : await this.db
              .select({ name: botBinding.profile })
              .from(botBinding)
              .innerJoin(hermesInstallation, eq(botBinding.installationId, hermesInstallation.id))
              .where(
                and(
                  target.kind === "primary"
                    ? eq(hermesInstallation.primary, true)
                    : eq(hermesInstallation.id, target.id),
                  isNull(hermesInstallation.revokedAt),
                  isNull(botBinding.retiredAt),
                ),
              );
      const listed = await hub.discover(prior.map((row) => row.name)).catch(() => {
        throw new BindingError("unreachable");
      });
      const write = async () => {
        signal?.throwIfAborted();
        // Read here, after every write before this one: a Bot may be deleted during the listing.
        const roster = await this.withoutDeleted(listed);
        if (target.kind === "known") {
          const snapshot = await this.unchanged(target.id, roster);
          if (snapshot) return snapshot;
        }
        const bound = await this.db.transaction(
          async (tx) => {
            signal?.throwIfAborted();
            const home = await installation(tx, target, roster.identity);
            const result = await reconcile(tx, home, roster);
            signal?.throwIfAborted();
            return result;
          },
          { behavior: "immediate" },
        );
        // In the same queue: two homes read at once would otherwise contend for the write lock.
        await grantSoleOwner(this.db);
        return bound;
      };
      return await this.inOrder(write);
    };
    const pending = previous ? previous.then(run, run) : run();
    this.reads.set(key, pending);
    try {
      return await pending;
    } finally {
      if (this.reads.get(key) === pending) this.reads.delete(key);
    }
  }

  async history(installationId: string, names: string[]) {
    const ids = names.filter((name) => COMPANY_BOT_ID.test(name));
    return this.db
      .select({
        installationId: botBinding.installationId,
        profile: botBinding.profile,
        botId: botBinding.botId,
        start: botBinding.boundAt,
        end: botBinding.retiredAt,
      })
      .from(botBinding)
      .where(
        or(
          and(eq(botBinding.installationId, installationId), inArray(botBinding.profile, names)),
          ids.length ? inArray(botBinding.botId, ids) : undefined,
        ),
      );
  }

  /** Use the same transport for verification and execution. A late reply cannot follow a new binding. */
  async run<Home extends Discovery, Result>(
    botId: string,
    connect: (installationId: string) => Promise<Home | null>,
    execute: (home: Home, target: BoundProfile) => Promise<Result>,
    companion?: AbortSignal,
  ): Promise<Result> {
    const active = await activeBinding(this.db, botId);
    const hub = await connect(active.installationId).catch(() => null);
    if (!hub) throw new BindingError("unreachable");
    const { bots } = await this.refresh(active.installationId, hub, companion);
    const target = bots.find((bot) => bot.botId === botId);
    if (!target) throw new BindingError("removed");
    const result = await execute(hub, target);
    // A turn can outlive a rename, deletion or revocation. Never replay a possibly completed write.
    const [current] = await this.db
      .select({ id: botBinding.id })
      .from(botBinding)
      .innerJoin(hermesInstallation, eq(botBinding.installationId, hermesInstallation.id))
      .where(
        and(
          eq(botBinding.id, target.bindingId),
          isNull(botBinding.retiredAt),
          isNull(hermesInstallation.revokedAt),
        ),
      );
    if (!current) throw new BindingError("changed");
    return result;
  }
}
