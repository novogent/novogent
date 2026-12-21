import { inArray } from "drizzle-orm";
import { teammateReceipt } from "@novogent/db/schema/installations";
import { relayDigest, teammateMessage } from "./teammate-message";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import type { HistoryItem } from "../schemas/chat";

import { workspaceFile, writePromptFile } from "./files";
import type { Database } from "@novogent/db";
import { NoSuchBot, type HermesHub } from "@novogent/hermes";

import { BotDirectory, type BoundProfile } from "./bindings";

interface Index {
  directory: BotDirectory;
  installationId: string;
  byId: Map<string, BoundProfile>;
  byName: Map<string, BoundProfile>;
}

const directories = new WeakMap<Database, BotDirectory>();
const verified = new WeakMap<HermesHub, Index>();

export function directoryOf(db: Database): BotDirectory {
  let directory = directories.get(db);
  if (!directory) {
    directory = new BotDirectory(db);
    directories.set(db, directory);
  }
  return directory;
}

function remember(
  hub: HermesHub,
  directory: BotDirectory,
  result: { installationId: string; bots: BoundProfile[] },
) {
  const prior = verified.get(hub);
  if (prior && (prior.directory !== directory || prior.installationId !== result.installationId)) {
    throw new Error("Cannot change a connected Hermes installation");
  }
  const byId = new Map(result.bots.map((bot) => [bot.botId, bot]));
  const byName = new Map(result.bots.map((bot) => [bot.profile.name, bot]));
  verified.set(hub, { directory, installationId: result.installationId, byId, byName });
  return result.bots;
}

/** Resolve a past event against the intervals of this home, never today's namesake. */
export function ownersAt(hub: HermesHub, names: Set<string>) {
  return historicalOwners(indexOf(hub), names);
}

export async function historicalOwners(
  { directory, installationId }: Pick<Index, "directory" | "installationId">,
  names: Set<string>,
) {
  const rows = names.size ? await directory.history(installationId, [...names]) : [];
  return (name: string, timeMs: number | null): string | undefined =>
    timeMs === null
      ? undefined
      : rows.find(
          (row) =>
            (row.botId === name ||
              (row.installationId === installationId && row.profile === name)) &&
            row.start.getTime() <= timeMs &&
            (!row.end || row.end.getTime() > timeMs),
        )?.botId;
}

/** A transcript can outlive a binding. Only attribute a name inside its verified interval. */
export async function attributeHistory(
  db: Database,
  installationId: string,
  items: HistoryItem[],
  recipient: string,
) {
  const names = new Set<string>();
  const relays = new Map<
    string,
    { item: Extract<HistoryItem, { kind: "message" }>; bot: string }[]
  >();
  for (const item of items) {
    if (item.kind !== "message") continue;
    if (item.teammate) names.add(item.teammate);
    else if (item.via === "teammate") {
      const relay = teammateMessage(item.text);
      if (relay && COMPANY_BOT_ID.test(relay.bot)) {
        const key = relayDigest(relay.bot, recipient, item.text);
        const matches = relays.get(key) ?? [];
        matches.push({ item, bot: relay.bot });
        relays.set(key, matches);
        item.text = relay.text;
      }
    }
    for (const event of item.board ?? []) if (event.bot) names.add(event.bot);
  }
  if (relays.size) {
    const receipts = await db
      .select()
      .from(teammateReceipt)
      .where(inArray(teammateReceipt.digest, [...relays.keys()]));
    for (const { digest } of receipts) {
      for (const { item, bot } of relays.get(digest) ?? []) {
        item.teammate = bot;
        names.add(bot);
      }
    }
  }
  if (!names.size) return items;
  const lookup = await historicalOwners({ directory: directoryOf(db), installationId }, names);
  for (const item of items) {
    if (item.kind !== "message") continue;
    const at = item.at === null ? null : item.at < 1e12 ? item.at * 1000 : item.at;
    const owner = (profile: string) => lookup(profile, at);
    if (item.teammate) item.teammate = owner(item.teammate);
    for (const event of item.board ?? []) if (event.bot) event.bot = owner(event.bot);
  }
  return items;
}

/** Register the local root once, before publishing it to any server worker. */
export async function bindPrimary(db: Database, hub: HermesHub) {
  const directory = directoryOf(db);
  return remember(hub, directory, await directory.primary(hub));
}

/** A companion is either freshly enrolled or checked against its stored identity. */
export async function bindCompanion(
  db: Database,
  hub: HermesHub,
  reconnect?: { id: string; signal: AbortSignal },
) {
  const directory = directoryOf(db);
  const roster = reconnect
    ? await directory.refresh(reconnect.id, hub, reconnect.signal)
    : await directory.enroll(hub);
  remember(hub, directory, roster);
  return roster.installationId;
}

export function installationOf(hub: HermesHub): string {
  return indexOf(hub).installationId;
}

function indexOf(hub: HermesHub): Index {
  const index = verified.get(hub);
  if (!index) throw new Error("Unverified Hermes installation");
  return index;
}

const reading = new WeakMap<HermesHub, Promise<BoundProfile[]>>();

/** Concurrent requests share one verification, never a cached result of a previous request. */
export function verifyTargets(hub: HermesHub): Promise<BoundProfile[]> {
  const running = reading.get(hub);
  if (running) return running;
  const refresh = discoverBots(hub).finally(() => {
    if (reading.get(hub) === refresh) reading.delete(hub);
  });
  reading.set(hub, refresh);
  return refresh;
}

/** Publish a complete snapshot only after the registry transaction commits. */
export async function discoverBots(hub: HermesHub): Promise<BoundProfile[]> {
  const before = indexOf(hub);
  const { directory, installationId } = before;
  const roster = await directory.refresh(installationId, hub);
  const bots = remember(hub, directory, roster);
  if (
    before.byId.size !== bots.length ||
    bots.some((bot) => before.byId.get(bot.botId)?.bindingId !== bot.bindingId)
  ) {
    await writePromptFile(hub, "workspace.json", workspaceFile(hub.workspace, bots));
  }
  return bots;
}

export function bindingOf(hub: HermesHub, botId: string): BoundProfile {
  const found = indexOf(hub).byId.get(botId);
  if (!found) throw new NoSuchBot("No active Bot on this installation");
  return found;
}

export function profileName(hub: HermesHub, botId: string): string {
  return bindingOf(hub, botId).profile.name;
}

/** Use only for a raw value received from this verified installation. */
export function botIdOf(hub: HermesHub, profile: string): string {
  const found = indexOf(hub).byName.get(profile);
  if (!found) throw new NoSuchBot("No active profile on this installation");
  return found.botId;
}

export function companyBot(hub: HermesHub, botId: string) {
  return hub.bot(profileName(hub, botId));
}
