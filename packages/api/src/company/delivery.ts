import { skills, skillCache } from "@novogent/hermes";
import { choicesFor } from "./skill-choices";
import { knowledgeRevision, applyKnowledge } from "./knowledge";
import { randomUUID } from "node:crypto";

import type { Database } from "@novogent/db";
import { auditEntry } from "@novogent/db/schema/company";
import { hermesPeer } from "@novogent/db/schema/installations";
import { and, eq, isNotNull } from "drizzle-orm";

import type { PolicyApplied } from "../schemas/company";
import { activeBinding, BindingError, type BoundProfile } from "./bindings";
import { budgetDesk } from "./budget";
import { cardDesk } from "./cards";
import { holdsPromptFiles } from "./files";
import { goalDesk } from "./goals";
import { directoryOf, discoverBots, installationOf } from "./identity";
import { companyHomes, type CompanySource } from "./installations";
import { neverFile, readNeverRules } from "./never-file";
import { organizationDesk } from "./organization";
import { companyZone } from "./clock";
import { applyHomePolicy, readPolicy, type PolicyChange } from "./policy";
import { publication, publishAt } from "./publication";
import { RemoteHome } from "./remote";
import { onlyOwnComputer } from "./work-place";

const generations = new WeakMap<Database, number>();

/** Invalidate live authority before an edit can race an earlier publication's acknowledgement. */
export function invalidateKnowledge(db: Database) {
  generations.set(db, (generations.get(db) ?? 0) + 1);
  accepted(db).clear();
}

/** Publication runs even on failure. A partially written revision must be reconciled before use. */
export function changeKnowledge<T>(source: CompanySource, change: () => Promise<T>) {
  return skills.inTurn("company:knowledge", async () => {
    invalidateKnowledge(source.db);
    changing.add(source.db);
    try {
      return await change();
    } finally {
      invalidateKnowledge(source.db);
      await publishCompany(source).finally(() => changing.delete(source.db));
    }
  });
}

interface Receipt {
  revision: string;
  updatedAt: number | null;
  members: Map<string, string>;
  destination: object;
  snapshot: string;
}

const receipts = new WeakMap<Database, Map<string, Receipt>>();
const publishing = new WeakMap<Database, Promise<unknown>>();
/** Databases whose know-how is being changed, before the publication that follows. */
const changing = new WeakSet<Database>();

/** Whether a new revision is on its way, so authority that is missing now may be back in a moment. */
export const publicationPending = (db: Database) => publishing.has(db) || changing.has(db);

function accepted(db: Database) {
  let records = receipts.get(db);
  if (!records) {
    records = new Map<string, Receipt>();
    receipts.set(db, records);
  }
  return records;
}

export function acknowledgedBot(db: Database, bot: BoundProfile, destination: object) {
  const receipt = accepted(db).get(bot.installationId);
  return receipt?.destination === destination && receipt.members.get(bot.botId) === bot.bindingId;
}

export function acknowledged(db: Database, id: string, home: RemoteHome) {
  return !home.signal.aborted && accepted(db).get(id)?.destination === home;
}

/**
 * Never renew a disconnected installation's authority from its last known directory. Without a
 * revision, only the company's own home passes, and only while nothing is published to it.
 */
export async function currentAuthority(
  source: CompanySource,
  botId: string,
  revision: string | null,
) {
  const { db, installations } = source;
  const { installationId, bindingId, primary } = await activeBinding(db, botId);
  // A paired computer has no authority while the workspace keeps Bots on their own.
  if (!primary && (await onlyOwnComputer(db))) return false;
  const proof = accepted(db).get(installationId);
  if (revision === null) return primary && !proof;
  if (!proof || proof.revision !== revision || proof.members.get(botId) !== bindingId) return false;
  const target = primary ? await source.hermes() : installations?.destination(installationId);
  if (!target || target !== proof.destination) return false;
  if (target instanceof RemoteHome) {
    if (
      target.signal.aborted ||
      !(await installations?.enrollment.admitted(installationId, target))
    )
      return false;
  } else if (!holdsPromptFiles(target)) return false;
  if (!(await budgetDesk(source).canStart(botId))) return false;
  const { updatedAt } = await readPolicy(db);
  return (
    (updatedAt?.getTime() ?? null) === proof.updatedAt && accepted(db).get(installationId) === proof
  );
}

const missed = (): PolicyApplied => ({ written: false, everyBot: false, failed: [] });

/** A revision can be superseded while a Hermes is refreshing a warm chat. Re-read inside the queue. */
export async function publishCompany(source: CompanySource, change?: PolicyChange) {
  const { db } = source;
  // The server applies the plan reserve itself, whichever way the policy changed.
  if (change?.fields.includes("planReserve")) void budgetDesk(source).applyNow();
  const previous = publishing.get(db) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(() => deliver(source, change));
  publishing.set(db, run);
  try {
    return await run;
  } finally {
    if (publishing.get(db) === run) publishing.delete(db);
  }
}

async function deliver(source: CompanySource, change?: PolicyChange): Promise<PolicyApplied> {
  const { db, installations } = source;
  const generation = generations.get(db);
  const stored = await readPolicy(db);
  const updatedAt = stored.updatedAt?.getTime() ?? null;
  if (change && change.updatedAt !== updatedAt) return missed();
  const primary = await source.hermes().catch(() => null);
  const zone = await companyZone(db);
  const homes = await companyHomes(db, source.candidate);
  if (!homes.length) return missed();
  const managed =
    homes.length > 1 ||
    (
      await db
        .select({ id: hermesPeer.installationId })
        .from(hermesPeer)
        .where(isNotNull(hermesPeer.admittedAt))
        .limit(1)
    ).length > 0;
  if (!change && !managed) return { written: true, everyBot: true, failed: [] };
  const shared = managed
    ? await Promise.all([
        organizationDesk(source).sections(source.candidate),
        goalDesk(source).rendered(),
        cardDesk(source).ratings(),
      ])
    : null;

  const library =
    managed && primary?.workspace
      ? await skillCache.readCompanySkills(primary, new Set()).catch(() => null)
      : primary
        ? []
        : null;
  const send = async (id: string, main: boolean, identity: string) => {
    const target = main ? primary : installations?.destination(id, source.candidate);
    if (!target) throw new BindingError("unreachable");
    const remote = target instanceof RemoteHome;
    const bots: BoundProfile[] = remote
      ? (await directoryOf(db).refresh(id, target, target.signal)).bots
      : await discoverBots(target);
    if (!remote && (installationOf(target) !== id || !holdsPromptFiles(target)))
      throw new BindingError("unreachable");
    const reviewBot = bots.find((item) => item.botId === stored.policy.reviewBot)?.botId ?? null;
    const policy = { ...stored.policy, reviewBot };
    const members = bots.map(({ profile, proof, botId }) => ({
      name: profile.name,
      proof,
      botId,
      role: shared?.[0]?.roles[botId] ?? null,
      ratings: shared?.[2][botId] ?? null,
    }));
    if (!shared) {
      if (!change || remote) throw new BindingError("mismatch");
      const applied = await applyHomePolicy(target, members, {
        after: policy,
        fields: change.fields,
        zone,
      });
      return { applied, count: bots.length };
    }
    const [organization, goals] = shared;
    if (!organization) throw new BindingError("unreachable");
    const { directory } = organization;
    // Read for each home, so a rule changed while another publication waits is in it.
    const never = neverFile(await readNeverRules(db));
    const data = { policy, members, goals, directory, never, zone };
    if (!main && !library) throw new BindingError("unreachable");
    const reading = main || !library ? null : await choicesFor(db, bots, library);
    const version = reading ? knowledgeRevision(reading) : null;
    const snapshot = JSON.stringify([data, version]);
    const prior = accepted(db).get(id);
    if (
      prior?.destination === target &&
      prior.updatedAt === updatedAt &&
      prior.snapshot === snapshot
    )
      return { applied: { written: true, everyBot: true, failed: [] }, count: bots.length };
    accepted(db).delete(id);
    if (reading) {
      const owner = bots.find((bot) => bot.profile.name === "default");
      if (!owner) throw new BindingError("mismatch");
      if (remote) {
        const result = await target.ability(owner, { kind: "knowledge", value: reading });
        if (result.kind !== "knowledge" || result.revision !== version)
          throw new BindingError("mismatch");
      } else if ((await applyKnowledge(target, reading)) !== version)
        throw new BindingError("mismatch");
    }
    const revision = randomUUID();
    const value = publication.parse({ kind: "publish", revision, ...data });
    const applied = remote
      ? await target.publish(value)
      : await publishAt(target, identity, value, new AbortController().signal, main);
    if (remote && target.signal.aborted) throw new BindingError("unreachable");
    if (generation !== generations.get(db)) throw new BindingError("changed");
    if (applied.written && applied.everyBot && applied.failed.length === 0)
      accepted(db).set(id, {
        revision,
        updatedAt,
        destination: target,
        snapshot,
        members: new Map(bots.map(({ botId, bindingId }) => [botId, bindingId])),
      });
    return { applied, count: bots.length };
  };

  const results = await Promise.all(
    homes.map(({ id, primary, identity }) =>
      send(id, primary, identity).catch(() => {
        accepted(db).delete(id);
        return { applied: missed(), count: 0 };
      }),
    ),
  );
  if (((await readPolicy(db)).updatedAt?.getTime() ?? null) !== updatedAt) return missed();
  const outcome = {
    written: results.every(({ applied }) => applied.written),
    everyBot: results.every(({ applied }) => applied.everyBot),
    failed: results.flatMap(({ applied }) => applied.failed).sort(),
  };
  if (updatedAt !== null && outcome.everyBot) {
    const of = results.reduce((sum, item) => sum + item.count, 0);
    const reached = results.reduce(
      (sum, { count, applied }) =>
        sum + (applied.written ? Math.max(0, count - applied.failed.length) : 0),
      0,
    );
    await db
      .update(auditEntry)
      .set({ reach: { reached, of } })
      .where(and(eq(auditEntry.subject, "policy"), eq(auditEntry.at, new Date(updatedAt))));
  }
  return outcome;
}
