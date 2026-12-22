import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

import type { Session } from "@novogent/auth";
import { grantSoleOwner } from "@novogent/auth/bot-access";
import type { Database } from "@novogent/db";
import { session, user } from "@novogent/db/schema/auth";
import { decision, operatingPolicy } from "@novogent/db/schema/company";
import { workLink } from "@novogent/db/schema/goals";
import {
  botBinding,
  hermesDirectory,
  hermesInstallation,
  hermesPeer,
  hermesTrustEvent,
} from "@novogent/db/schema/installations";
import { orgMember } from "@novogent/db/schema/organization";
import {
  companionKey,
  replacementProofSchema,
  type ReplacementProof,
} from "@novogent/installer/companion-config";
import { ORPCError } from "@orpc/server";
import { and, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";

import {
  machineLabel,
  type Machine,
  type MachineAction,
  type PairingRequest,
} from "../schemas/enrollment";
import { BindingError, registerPeer } from "./bindings";
import { hostTarget } from "./callbacks";
import type { CompanyHermes } from "./installations";
import type { Tx } from "@novogent/db/audit";
import type { RemoteHome } from "./remote";

export const machineProof = z
  .strictObject({
    address: machineLabel,
    credential: companionKey,
    grant: companionKey.optional(),
    replacement: replacementProofSchema.optional(),
  })
  .refine(({ replacement, grant }) => !replacement || grant !== undefined);
type Proof = z.infer<typeof machineProof>;
type Actor = { person: string; session: string };
type Grant = {
  actor: Actor;
  company: string;
  request: PairingRequest;
  expiresAt: number;
  used: boolean;
  revoked: Set<string>;
};
type Link = { home: RemoteHome; capabilities: Machine["capabilities"] };
type Action = typeof hermesTrustEvent.$inferInsert.action;

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const actorOf = (owner: Session): Actor => ({ person: owner.user.id, session: owner.session.id });

async function requireOwner(db: Database | Tx, actor: Actor) {
  const [owner] = await db
    .select({ id: user.id })
    .from(user)
    .innerJoin(session, eq(session.userId, user.id))
    .where(
      and(
        eq(user.id, actor.person),
        eq(user.superadmin, true),
        eq(session.id, actor.session),
        gt(session.expiresAt, new Date()),
      ),
    );
  if (!owner) throw new ORPCError("FORBIDDEN");
}

async function audit(tx: Tx, actor: Actor, action: Action, installationId: string | null) {
  await tx
    .insert(hermesTrustEvent)
    .values({ id: randomUUID(), actorId: actor.person, action, installationId });
}

async function activePeer(db: Database | Tx, id: string) {
  const [row] = await db
    .select({ peer: hermesPeer, identity: hermesInstallation.identity })
    .from(hermesPeer)
    .innerJoin(hermesInstallation, eq(hermesPeer.installationId, hermesInstallation.id))
    .where(
      and(
        eq(hermesInstallation.id, id),
        eq(hermesInstallation.primary, false),
        isNull(hermesInstallation.revokedAt),
      ),
    );
  if (!row) throw new BindingError("unknown");
  return row;
}

async function primaryId(db: Database | Tx) {
  const [root] = await db
    .select({ id: hermesInstallation.id })
    .from(hermesInstallation)
    .where(and(eq(hermesInstallation.primary, true), isNull(hermesInstallation.revokedAt)));
  if (!root) throw new BindingError("unreachable");
  return root.id;
}

/** A restored directory begins a new interval. The old interval remains in history, and
 * outstanding operations still refer to that closed interval. */
async function recoverBindings(tx: Tx, { id, bindings }: ReplacementProof) {
  const active = and(eq(botBinding.installationId, id), isNull(botBinding.retiredAt));
  const rows = await tx.select().from(botBinding).where(active);
  if (rows.length !== bindings.length || !rows.some((row) => row.profile === "default"))
    throw new BindingError("mismatch");
  const current = new Map(rows.map((row) => [row.botId, row]));
  // The company may have committed just before the companion lost its pairing receipt.
  // A new grant can retry that exact transition, never a mixture of two generations.
  const applied = bindings.every((item) => current.get(item.botId)?.proof === item.proof);
  const [first] = rows;
  if (!first) throw new BindingError("mismatch");
  const before = applied
    ? await tx
        .select()
        .from(botBinding)
        .where(and(eq(botBinding.installationId, id), eq(botBinding.retiredAt, first.boundAt)))
    : rows;
  const remaining = new Map(before.map((row) => [row.botId, row]));
  const used = new Set(before.map((row) => row.proof));
  const now = new Date();
  const next = bindings.map(({ botId, profile, previous, proof }) => {
    const row = current.get(botId);
    const previousRow = remaining.get(botId);
    if (
      !row ||
      !previousRow ||
      row.main ||
      row.profile !== profile ||
      previousRow.profile !== profile ||
      previousRow.proof !== previous ||
      (applied && previousRow.retiredAt?.getTime() !== row.boundAt.getTime()) ||
      used.has(proof) ||
      !hostTarget.shape.proof.safeParse(proof).success
    )
      throw new BindingError("mismatch");
    remaining.delete(botId);
    used.add(proof);
    return { ...row, id: randomUUID(), proof, boundAt: now };
  });
  if (!applied) {
    await tx.update(botBinding).set({ retiredAt: now }).where(active);
    await tx.insert(botBinding).values(next);
  }
  await tx.delete(hermesDirectory).where(eq(hermesDirectory.installationId, id));
}

/** Never orphan an assignment or hand it to another home just because a profile name matches. */
async function retire(tx: Tx, id: string) {
  const bindings = await tx
    .select({ id: botBinding.botId, main: botBinding.main })
    .from(botBinding)
    .where(and(eq(botBinding.installationId, id), isNull(botBinding.retiredAt)));
  const ids = bindings.map((row) => row.id);
  if (ids.length) {
    const members = ids.map((key) => "bot:" + key);
    if (
      bindings.some((row) => row.main) ||
      (
        await tx
          .select({ id: decision.id })
          .from(decision)
          .where(
            and(
              inArray(decision.botId, ids),
              or(eq(decision.status, "pending"), isNull(decision.deliveredAt)),
            ),
          )
          .limit(1)
      ).length ||
      (
        await tx
          .select({ id: workLink.cardId })
          .from(workLink)
          .where(inArray(workLink.assignee, ids))
          .limit(1)
      ).length ||
      (
        await tx
          .select({ id: operatingPolicy.id })
          .from(operatingPolicy)
          .where(inArray(operatingPolicy.reviewBot, ids))
          .limit(1)
      ).length ||
      (
        await tx
          .select({ id: orgMember.id })
          .from(orgMember)
          .where(inArray(orgMember.reportsTo, members))
          .limit(1)
      ).length
    )
      throw new ORPCError("CONFLICT");
  }
  const now = new Date();
  await tx
    .update(botBinding)
    .set({ retiredAt: now })
    .where(and(eq(botBinding.installationId, id), isNull(botBinding.retiredAt)));
  await tx.update(hermesInstallation).set({ revokedAt: now }).where(eq(hermesInstallation.id, id));
}

/** The server keeps only digests. Sign-out, rotation and a server restart all cancel pending proof. */
export class Enrollment {
  private readonly grants = new Map<string, Grant>();
  private readonly rotating = new Map<string, string>();
  private readonly links = new Map<string, Link>();
  private readonly checking = new Set<RemoteHome>();
  private closed = false;

  constructor(
    private readonly db: Database,
    private readonly company: CompanyHermes,
  ) {}

  async companyId() {
    if (this.closed) throw new BindingError("unreachable");
    return primaryId(this.db);
  }

  private invalidate(id?: string, owner?: string) {
    for (const [hash, grant] of this.grants) {
      if (
        grant.expiresAt <= Date.now() ||
        grant.actor.person === owner ||
        (id && "id" in grant.request && grant.request.id === id)
      )
        this.grants.delete(hash);
    }
  }

  private async drop(id: string) {
    this.links.get(id)?.home.close();
    this.links.delete(id);
    await this.company.disconnect(id);
  }

  close() {
    this.closed = true;
    this.grants.clear();
    this.rotating.clear();
    for (const home of this.checking) home.close();
    for (const { home } of this.links.values()) home.close();
    this.links.clear();
  }

  async issue(owner: Session, request: PairingRequest) {
    const actor = actorOf(owner);
    const id = "id" in request ? request.id : undefined;
    const { company, previous } = await this.db.transaction(
      async (tx) => {
        await requireOwner(tx, actor);
        const company = await primaryId(tx);
        let previous: string | null = null;
        if (id) {
          previous = (await activePeer(tx, id)).peer.credentialDigest;
          await tx
            .update(hermesPeer)
            .set({ credentialDigest: null })
            .where(eq(hermesPeer.installationId, id));
        }
        await audit(tx, actor, id ? "rotate" : "grant", id ?? null);
        return { company, previous };
      },
      { behavior: "immediate" },
    );
    this.invalidate(id, actor.person);
    // Keep rejecting the old credential if the owner has to issue another rotation grant.
    if (id && previous) this.rotating.set(id, previous);
    if (id) await this.drop(id);
    if (this.closed) throw new BindingError("unreachable");
    const secret = randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + 5 * 60_000;
    this.grants.set(digest(secret), {
      actor,
      company,
      request,
      expiresAt,
      used: false,
      revoked: new Set(),
    });
    return { code: company + "." + secret, expiresAt };
  }

  private async resume(db: Database | Tx, home: RemoteHome, hash: string) {
    const [existing] = await db
      .select({ id: hermesInstallation.id })
      .from(hermesInstallation)
      .where(
        and(
          eq(hermesInstallation.identity, home.session.installation),
          isNull(hermesInstallation.revokedAt),
        ),
      );
    if (!existing) throw new BindingError("unknown");
    const { peer } = await activePeer(db, existing.id);
    if (
      !peer.credentialDigest ||
      peer.paused ||
      peer.credentialDigest.length !== hash.length ||
      !timingSafeEqual(Buffer.from(peer.credentialDigest), Buffer.from(hash))
    )
      throw new BindingError("mismatch");
    return existing.id;
  }

  /** Probe only after validating authority. Recheck it atomically after the network round trip. */
  async accept(home: RemoteHome, proof: Proof) {
    const key = proof.grant && digest(proof.grant);
    const grant = key ? this.grants.get(key) : undefined;
    const hash = digest(proof.credential);
    const { company, installation } = home.session;
    let consumed = false;
    this.checking.add(home);
    try {
      const parsed = machineProof.safeParse(proof);
      if (this.closed || proof.credential === proof.grant || !parsed.success)
        throw new BindingError("mismatch");
      const { replacement, address } = parsed.data;
      if (key) {
        if (
          !grant ||
          grant.used ||
          grant.revoked.has(installation) ||
          grant.company !== company ||
          grant.expiresAt <= Date.now()
        )
          throw new BindingError("mismatch");
        grant.used = true;
        consumed = true;
        await requireOwner(this.db, grant.actor);
        if (replacement && (!("id" in grant.request) || grant.request.id !== replacement.id))
          throw new BindingError("mismatch");
        if (
          "id" in grant.request &&
          (this.rotating.get(grant.request.id) === hash ||
            (await activePeer(this.db, grant.request.id)).identity !== installation)
        )
          throw new BindingError("mismatch");
      } else {
        await this.resume(this.db, home, hash);
      }
      if (company !== (await primaryId(this.db))) throw new BindingError("mismatch");
      const capabilities = await home.probe(AbortSignal.timeout(10_000));
      const id = await this.db.transaction(
        async (tx) => {
          if (company !== (await primaryId(tx))) throw new BindingError("mismatch");
          const description = {
            address,
            version: home.session.hermes,
            lastSeenAt: new Date(),
          };
          let target: string;
          if (grant && key) {
            await requireOwner(tx, grant.actor);
            if ("id" in grant.request) {
              target = grant.request.id;
              const { identity } = await activePeer(tx, target);
              if (identity !== installation) throw new BindingError("mismatch");
              if (replacement) {
                if (replacement.id !== target) throw new BindingError("mismatch");
                await recoverBindings(tx, replacement);
              }
              await tx
                .update(hermesPeer)
                .set({
                  ...description,
                  credentialDigest: hash,
                  paused: false,
                  ...(replacement ? { admittedAt: null } : {}),
                })
                .where(eq(hermesPeer.installationId, target));
            } else {
              target = (await registerPeer(tx, installation)).id;
              await tx.insert(hermesPeer).values({
                ...description,
                installationId: target,
                label: grant.request.label,
                credentialDigest: hash,
              });
            }
            await audit(tx, grant.actor, "pair", target);
            if (
              this.grants.get(key) !== grant ||
              grant.revoked.has(installation) ||
              grant.expiresAt <= Date.now()
            )
              throw new BindingError("removed");
          } else {
            target = await this.resume(tx, home, hash);
            await tx
              .update(hermesPeer)
              .set(description)
              .where(eq(hermesPeer.installationId, target));
          }
          if (this.links.has(target)) throw new BindingError("duplicate");
          home.signal.throwIfAborted();
          return target;
        },
        { behavior: "immediate" },
      );
      home.signal.throwIfAborted();
      if (this.closed || this.links.has(id)) throw new BindingError("unreachable");
      this.rotating.delete(id);
      this.links.set(id, { home, capabilities });
      home.signal.addEventListener(
        "abort",
        () => {
          if (this.links.get(id)?.home === home) this.links.delete(id);
        },
        { once: true },
      );
      return id;
    } catch (error) {
      home.close();
      throw error;
    } finally {
      this.checking.delete(home);
      if (key && consumed) this.grants.delete(key);
    }
  }

  private async linked(db: Database | Tx, id: string, home: RemoteHome) {
    const { peer, identity } = await activePeer(db, id);
    if (
      this.closed ||
      home.signal.aborted ||
      this.links.get(id)?.home !== home ||
      identity !== home.session.installation ||
      peer.paused
    )
      throw new BindingError("unreachable");
    return peer;
  }

  async admitted(id: string, home: RemoteHome) {
    const peer = await this.linked(this.db, id, home);
    return peer.admittedAt !== null && this.company.destination(id) === home;
  }

  async admit(id: string, home: RemoteHome) {
    await this.db.transaction(
      async (tx) => {
        const peer = await this.linked(tx, id, home);
        if (!peer.admittedAt)
          await tx
            .update(hermesPeer)
            .set({ admittedAt: new Date() })
            .where(eq(hermesPeer.installationId, id));
        home.signal.throwIfAborted();
      },
      { behavior: "immediate" },
    );
    // Its Bots count from here on; on every connection, so a server that stopped in between makes up for it.
    await grantSoleOwner(this.db);
  }

  async list(owner: Session): Promise<Machine[]> {
    await requireOwner(this.db, actorOf(owner));
    const local = await this.company.resolve().catch(() => null);
    const rows = await this.db
      .select({ record: hermesInstallation, peer: hermesPeer })
      .from(hermesInstallation)
      .leftJoin(hermesPeer, eq(hermesInstallation.id, hermesPeer.installationId))
      .where(isNull(hermesInstallation.revokedAt))
      .orderBy(hermesInstallation.enrolledAt, hermesInstallation.id);
    return rows.map(({ record, peer }): Machine => {
      const link = this.links.get(record.id);
      const state = record.primary
        ? local
          ? "online"
          : "offline"
        : !peer?.credentialDigest
          ? "unpaired"
          : peer.paused
            ? "paused"
            : !link
              ? "offline"
              : peer.admittedAt && this.company.destination(record.id) === link.home
                ? "online"
                : "pending";
      return {
        id: record.id,
        identity: record.identity,
        primary: record.primary,
        label: peer?.label ?? null,
        address: peer?.address ?? null,
        version: (record.primary ? local?.install.version : peer?.version) ?? null,
        capabilities:
          record.primary && local ? ["roster", "busyInput"] : (link?.capabilities ?? []),
        lastSeenAt: record.primary && local ? Date.now() : (peer?.lastSeenAt.getTime() ?? null),
        state,
      };
    });
  }

  async manage(owner: Session, input: MachineAction) {
    const actor = actorOf(owner);
    const { id, action } = input;
    if (action === "test") {
      await requireOwner(this.db, actor);
      const link = this.links.get(id);
      if (!link) return { ok: false };
      try {
        link.capabilities = await link.home.probe(AbortSignal.timeout(10_000));
        if (this.links.get(id) !== link) return { ok: false };
        await this.db
          .update(hermesPeer)
          .set({ lastSeenAt: new Date() })
          .where(eq(hermesPeer.installationId, id));
        return { ok: this.links.get(id) === link };
      } catch {
        link.home.close();
        return { ok: false };
      }
    }
    const identity = await this.db.transaction(
      async (tx) => {
        await requireOwner(tx, actor);
        const row = await activePeer(tx, id);
        if (action === "revoke") await retire(tx, id);
        const changes =
          input.action === "rename"
            ? { label: input.label }
            : action === "revoke"
              ? { credentialDigest: null, paused: true }
              : { paused: action === "disconnect" };
        await tx.update(hermesPeer).set(changes).where(eq(hermesPeer.installationId, id));
        await audit(tx, actor, action, id);
        return row.identity;
      },
      { behavior: "immediate" },
    );
    if (action === "revoke" || action === "disconnect") {
      this.invalidate(id);
      // A general-purpose grant issued before removal cannot silently enroll the same home again.
      if (action === "revoke") {
        this.rotating.delete(id);
        for (const grant of this.grants.values()) grant.revoked.add(identity);
      }
      await this.drop(id);
    }
    return { ok: true };
  }
}
