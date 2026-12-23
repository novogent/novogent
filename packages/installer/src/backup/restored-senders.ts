import { randomUUID } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { isAlias, isMap, isScalar, isSeq, parseDocument, type Document } from "yaml";

import { writeAtomic } from "../state";

// Hermes keeps who may write to a Bot from outside in files of its home, which its backup holds:
// each profile's pairing stores, `.env` allowlists and the platforms' settings in its config files,
// and the root home's webhook subscriptions.

/** What a restore closed, for the company's audit log; never a webhook's secret. */
export interface ClosedSenders {
  senders: { profile: string; platform: string; userId: string }[];
  /** Allowlist settings that lost a name or an open door. */
  settings: { profile: string; key: string }[];
  webhooks: string[];
}

/** Hermes reads both and merges the older place into the one it uses. */
const PAIRING = [["platforms", "pairing"], ["pairing"]] as const;
const WEBHOOKS = "webhook_subscriptions.json";
/** Settings whose entries each let somebody in, unlike lists that only narrow where a Bot answers. */
const LISTS = /_(?:ALLOWED_USERS|ALLOWED_ROLES|GROUP_ALLOWED_CHATS|ALLOW_FROM)$/;
const OPEN_DOOR = /_ALLOW_(?:ALL_USERS|BOTS)$/;
/** The same settings in a config file; `gateway.json` is the older one Hermes reads under it. */
const CONFIGS = ["config.yaml", "gateway.json"];
const CONFIG_LISTS =
  /^(?:allow_from|allowFrom|group_allow_from|groupAllowFrom|group_allowed_chats|allowed_users|allowed_roles)$/;
/** Who may run every Hermes command. Empty or absent, it would make every sender such a person. */
const CONFIG_ADMINS = /^(?:group_)?allow_admin_from$/;
const CONFIG_DOORS = /^(?:allow_all_users|allow_bots)$/;
/**
 * In place of the last name of one group's own list (`groups.<id>.allow_from`). Hermes takes such
 * a list for no limit when it is empty, and this one for a limit nobody passes.
 */
const NOBODY = "nobody after a restore";
const ENV_LINE = /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=(.*)$/;

const isFile = (path: string) => lstatSync(path, { throwIfNoEntry: false })?.isFile() === true;
const isFolder = (path: string) =>
  lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true;

/** A Hermes JSON store; one that cannot be read holds nobody. */
function readStore(path: string): Record<string, unknown> {
  if (!isFile(path)) return {};
  try {
    const data: unknown = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
    return data && typeof data === "object" && !Array.isArray(data) ? { ...data } : {};
  } catch {
    return {};
  }
}

const writeStore = (path: string, data: object) =>
  writeAtomic(path, `${JSON.stringify(data, null, 2)}\n`, 0o600);

/** WhatsApp writes one person several ways: with a plus, a device or the address after the number. */
const sameId = (platform: string, id: string) =>
  platform.toLowerCase().startsWith("whatsapp")
    ? id
        .trim()
        .replace("+", "")
        .replace(/[:@].*$/, "")
    : id.trim();

/** `closed` gets each sender of `staged` that `live`, the profile being replaced, no longer has. */
function closePairings(
  profile: string,
  staged: string,
  live: string | null,
  closed: ClosedSenders,
): void {
  for (const place of PAIRING) {
    const folder = join(staged, ...place);
    if (!isFolder(folder)) continue;
    for (const name of readdirSync(folder)) {
      const [, platform, kind] = /^(.+)-(approved|pending)\.json$/.exec(name) ?? [];
      if (!platform || !kind) continue;
      const file = join(folder, name);
      if (kind === "pending") {
        writeStore(file, {});
        continue;
      }
      const still = new Set(
        PAIRING.flatMap((other) =>
          live ? Object.keys(readStore(join(live, ...other, name))) : [],
        ).map((id) => sameId(platform, id)),
      );
      const people = Object.entries(readStore(file));
      const kept = people.filter(([id]) => still.has(sameId(platform, id)));
      writeStore(file, Object.fromEntries(kept));
      for (const [userId] of people)
        if (!still.has(sameId(platform, userId)))
          closed.senders.push({ profile, platform, userId });
    }
  }
}

function unquote(raw: string): string {
  const value = raw.trim();
  const quoted = value.length > 1 && /^["']/.test(value) && value[0] === value.at(-1);
  return quoted ? value.slice(1, -1) : value;
}

/** An allowlist as Hermes reads it: a JSON list or names between commas. */
function namesIn(value: string): string[] {
  if (value.startsWith("["))
    try {
      const list: unknown = JSON.parse(value);
      if (Array.isArray(list)) return list.map((each) => String(each).trim()).filter(Boolean);
    } catch {
      // Not a list, so it is read as names below.
    }
  return value
    .split(",")
    .map((each) => each.trim())
    .filter(Boolean);
}

/** An open door's value: everyone, or for `allow_bots` other bots, with or without a mention. */
const isOn = (value: string | undefined) =>
  /^(?:1|true|yes|on|mentions|all)$/i.test(value?.trim() ?? "");

/** Hermes writes an approval into the allowlist too, so the pairing store alone closes nothing. */
function closeAllowlists(
  profile: string,
  staged: string,
  live: string | null,
  closed: ClosedSenders,
): void {
  const file = join(staged, ".env");
  if (!isFile(file)) return;
  const now = new Map<string, string>();
  const current = live && join(live, ".env");
  if (current && isFile(current))
    for (const line of readFileSync(current, "utf8").split(/\r?\n/)) {
      const [, key, value] = ENV_LINE.exec(line) ?? [];
      if (key && value !== undefined) now.set(key, unquote(value));
    }
  const before = readFileSync(file, "utf8").split(/\r?\n/);
  const after = before.flatMap((line) => {
    const [, key, raw] = ENV_LINE.exec(line) ?? [];
    if (!key || raw === undefined) return [line];
    const value = unquote(raw);
    if (OPEN_DOOR.test(key)) return isOn(value) && !isOn(now.get(key)) ? [] : [line];
    if (!LISTS.test(key)) return [line];
    const still = new Set(namesIn(now.get(key) ?? "").map((id) => sameId(key, id)));
    const names = namesIn(value);
    const kept = names.filter((id) => still.has("*") || still.has(sameId(key, id)));
    if (kept.length === names.length) return [line];
    // An empty list is removed, as Hermes does: nobody is in, and a new sender asks again.
    return kept.length > 0 ? [`${key}=${kept.join(",")}`] : [];
  });
  const changed = before.filter((line) => !after.includes(line));
  if (changed.length === 0) return;
  writeAtomic(file, after.join("\n"), 0o600);
  for (const line of changed) {
    const key = ENV_LINE.exec(line)?.[1];
    if (key) closed.settings.push({ profile, key });
  }
}

/** A Hermes config file, or null when Hermes could not read it either and lets nobody in by it. */
function readConfig(path: string): Document | null {
  if (!isFile(path)) return null;
  // As Hermes's own reader takes it: YAML 1.1, the last of two equal keys, ids of any length.
  const doc = parseDocument(readFileSync(path, "utf8"), {
    version: "1.1",
    uniqueKeys: false,
    intAsBigInt: true,
  });
  return doc.errors.length === 0 ? doc : null;
}

const stringOf = (value: unknown) =>
  typeof value === "object" && value !== null ? JSON.stringify(value) : String(value ?? "");

/** A config allowlist as text entries: a list, one id, or names between commas. */
const entriesOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(stringOf) : namesIn(stringOf(value));

/** The plain value at `path` of a plain document; undefined where it has none. */
const valueAt = (data: unknown, path: string[]): unknown =>
  path.reduce<unknown>(
    (at, key) =>
      at && typeof at === "object" && Object.hasOwn(at, key) ? Reflect.get(at, key) : undefined,
    data,
  );

/**
 * Closes the same settings in a profile's config files, wherever a platform keeps them: Hermes asks
 * these lists once an environment list is gone. A policy (`dm_policy`) lets nobody in by itself.
 */
function closeConfig(
  profile: string,
  staged: string,
  live: string | null,
  closed: ClosedSenders,
): void {
  for (const name of CONFIGS) {
    const file = join(staged, name);
    const doc = readConfig(file);
    if (!doc) continue;
    const now: unknown = live ? readConfig(join(live, name))?.toJS() : undefined;
    const settings: string[] = [];

    const closeList = (node: unknown, path: string[]): boolean => {
      const platform = path.find((key) => /^whatsapp/i.test(key)) ?? "";
      const still = new Set(entriesOf(valueAt(now, path)).map((id) => sameId(platform, id)));
      const stays = (id: string) =>
        (admins && id.startsWith("nobody-")) || still.has("*") || still.has(sameId(platform, id));
      // The second is how `limitSenders` in packages/hermes writes that nobody is an admin.
      const admins = CONFIG_ADMINS.test(path.at(-1) ?? "");
      const nobody = admins ? [`nobody-${randomUUID()}`] : path.at(-3) === "groups" ? [NOBODY] : [];
      if (isSeq(node)) {
        const kept = node.items.filter((item) =>
          stays(stringOf(isScalar(item) ? item.value : item)),
        );
        if (kept.length === node.items.length) return false;
        node.items = kept.length > 0 ? kept : nobody.map((each) => doc.createNode(each));
        return true;
      }
      if (!isScalar(node)) return false;
      const names = namesIn(stringOf(node.value));
      const kept = names.filter(stays);
      if (kept.length === names.length) return false;
      node.value = (kept.length > 0 ? kept : nobody).join(",");
      return true;
    };

    const visit = (node: unknown, path: string[]): void => {
      if (isSeq(node)) node.items.forEach((item, at) => visit(item, [...path, String(at)]));
      if (!isMap(node)) return;
      for (const pair of node.items) {
        const key = stringOf(isScalar(pair.key) ? pair.key.value : pair.key);
        const at = [...path, key];
        // A shared value is closed where it stands, for every setting that points at it.
        const value = isAlias(pair.value) ? pair.value.resolve(doc) : pair.value;
        if (CONFIG_LISTS.test(key) || CONFIG_ADMINS.test(key)) {
          if (closeList(value, at)) settings.push(at.join("."));
        } else if (CONFIG_DOORS.test(key)) {
          if (!isScalar(value) || !isOn(stringOf(value.value))) continue;
          if (isOn(stringOf(valueAt(now, at)))) continue;
          value.value = false;
          settings.push(at.join("."));
        } else if (!isAlias(pair.value)) visit(value, at);
      }
    };
    visit(doc.contents, []);
    if (settings.length === 0) continue;
    writeAtomic(file, doc.toString({ lineWidth: 0 }), 0o600);
    for (const key of settings) closed.settings.push({ profile, key });
  }
}

/** Turns off each route the replaced home does not have on with the same secret. */
function closeWebhooks(staged: string, live: string | null, closed: ClosedSenders): void {
  const file = join(staged, WEBHOOKS);
  if (!isFile(file)) return;
  const now = live ? readStore(join(live, WEBHOOKS)) : {};
  const route = (value: unknown): { enabled?: unknown; secret?: unknown } =>
    value && typeof value === "object" ? value : {};
  const routes = Object.entries(readStore(file)).map(([name, value]) => {
    const [saved, kept] = [route(value), route(now[name])];
    if (saved.enabled === false) return [name, value] as const;
    if (Object.hasOwn(now, name) && kept.enabled !== false && kept.secret === saved.secret)
      return [name, value] as const;
    closed.webhooks.push(name);
    return [name, { ...saved, enabled: false }] as const;
  });
  writeStore(file, Object.fromEntries(routes));
}

/**
 * Closes, in the isolated Hermes home a restore puts in place, the outside senders and webhooks
 * that ended after the backup was made: `live`, the home being replaced, says who is still let in.
 * With `live` null nobody can tell what ended, so every one of them is closed. A sender asks again
 * and an owner lets them in; a webhook is turned on again on its routine.
 */
export function closeEndedSenders(staged: string, live: string | null): ClosedSenders | null {
  const closed: ClosedSenders = { senders: [], settings: [], webhooks: [] };
  const profiles = join(staged, "profiles");
  const homes: [profile: string, path: string[]][] = [["default", []]];
  if (isFolder(profiles))
    for (const name of readdirSync(profiles))
      if (isFolder(join(profiles, name))) homes.push([name, ["profiles", name]]);
  for (const [profile, path] of homes) {
    const now = live && join(live, ...path);
    closePairings(profile, join(staged, ...path), now, closed);
    closeAllowlists(profile, join(staged, ...path), now, closed);
    closeConfig(profile, join(staged, ...path), now, closed);
  }
  closeWebhooks(staged, live, closed);
  return closed.senders.length + closed.settings.length + closed.webhooks.length > 0
    ? closed
    : null;
}
