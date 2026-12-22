import { createHash } from "node:crypto";

// How Novogent's memories are named in Honcho (ADR-026). Honcho names allow letters, digits, "_"
// and "-" only; a Bot, group, person or team id is escaped ("_" to "__", "." to "_o", ":" to "_c", "~" to "_t"),
// so a Honcho name always reads back as the memory it names.

/**
 * A memory Novogent keeps: a Bot's, a person's, a group's, a team's or the company's. A team is
 * named by its lead's member key (`bot:<Bot ID>` or `person:<user id>`), as the chart names it.
 */
export type MemoryRef =
  | { kind: "bot"; profile: string }
  | { kind: "person"; userId: string }
  | { kind: "group"; roomId: string }
  | { kind: "team"; lead: string }
  | { kind: "company" };

const HONCHO_NAME = /^[A-Za-z0-9_-]+$/;
const digest = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 8);

const escape = (raw: string) =>
  raw.replace(/_/g, "__").replace(/\./g, "_o").replace(/:/g, "_c").replace(/~/g, "_t");
const unescape = (name: string) =>
  name.replace(/_(_|o|c|t)/g, (_whole, code: string) =>
    code === "_" ? "_" : code === "o" ? "." : code === "c" ? ":" : "~",
  );

/** A Honcho name for `raw` under `prefix`; text outside the id rules keeps a digest instead. */
function honchoName(prefix: string, raw: string): string {
  const escaped = escape(raw);
  if (HONCHO_NAME.test(escaped)) return `${prefix}-${escaped}`;
  return `${prefix}-${raw.replace(/[^A-Za-z0-9-]/g, "-").slice(0, 100)}-${digest(raw)}`;
}

/** What the name of every person's peer, and of no other memory's, starts with. */
export const PERSON_PEER = "person-";

/** What the name of a writer without an account or a Bot of the company starts with. */
export const GUEST_PEER = "guest-";

/** The Honcho peer a memory is about, and that keeps it. */
export function peerOf(ref: MemoryRef): string {
  switch (ref.kind) {
    case "bot":
      return honchoName("bot", ref.profile);
    case "person":
      return honchoName("person", ref.userId);
    case "group":
      return honchoName("group", ref.roomId);
    case "team":
      return honchoName("team", ref.lead);
    case "company":
      return "company";
  }
}

/** The memory a Honcho peer keeps, or null when the peer is not one of Novogent's memories. */
export function refOfPeer(peer: string): MemoryRef | null {
  if (peer === "company") return { kind: "company" };
  const dash = peer.indexOf("-");
  if (dash < 0) return null;
  const ref = parseMemoryKey(`${peer.slice(0, dash)}:${unescape(peer.slice(dash + 1))}`);
  return ref && ref.kind !== "company" && peerOf(ref) === peer ? ref : null;
}

/** The Honcho session of a Hermes session. */
export const sessionOf = (hermesSessionId: string) => honchoName("s", hermesSessionId);

/**
 * How the API and the Bots' tools name a memory: `company`, `bot:<Bot ID>`, `group:<id>`,
 * `person:<id>` or `team:<lead's member key>`, such as `team:person:<id>`.
 */
export function memoryKey(ref: MemoryRef): string {
  switch (ref.kind) {
    case "bot":
      return `bot:${ref.profile}`;
    case "person":
      return `person:${ref.userId}`;
    case "group":
      return `group:${ref.roomId}`;
    case "team":
      return `team:${ref.lead}`;
    case "company":
      return "company";
  }
}

const BOT_ID = /^b~[a-f0-9]{32}$/;
const ROOM = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const USER = /^[A-Za-z0-9_-]{1,128}$/;

/** The memory a key names, or null when the key is not one. */
export function parseMemoryKey(key: string): MemoryRef | null {
  if (key === "company") return { kind: "company" };
  const colon = key.indexOf(":");
  if (colon < 0) return null;
  const kind = key.slice(0, colon);
  const id = key.slice(colon + 1);
  if (kind === "bot" && BOT_ID.test(id)) return { kind: "bot", profile: id };
  if (kind === "group" && ROOM.test(id)) return { kind: "group", roomId: id };
  if (kind === "person" && USER.test(id)) return { kind: "person", userId: id };
  if (kind === "team" && isMemberKey(id)) return { kind: "team", lead: id };
  return null;
}

/** Whether `key` names a member of the organization: `bot:<Bot ID>` or `person:<user id>`. */
export function isMemberKey(key: string): boolean {
  const colon = key.indexOf(":");
  const kind = key.slice(0, colon);
  const id = key.slice(colon + 1);
  return colon > 0 && ((kind === "bot" && BOT_ID.test(id)) || (kind === "person" && USER.test(id)));
}

/** Who wrote a turn, as Hermes carries it (`turn_author`). */
export interface TurnAuthor {
  id: string;
  name?: string | null;
  is_bot?: boolean | null;
}

/**
 * The peer a turn's author writes as: a person Novogent named (`person:<user id>`), a Bot
 * (`bot:<Bot ID>`), or anyone else under a digest of the id the gateway gave.
 */
export function authorPeer(author: TurnAuthor): string {
  const ref = parseMemoryKey(author.id);
  if (ref?.kind === "person" || ref?.kind === "bot") return peerOf(ref);
  return `${GUEST_PEER}${digest(author.id)}`;
}

/** The group a Bot's room session belongs to: Hermes titles it `Group: <room id>`. */
export function groupOfTitle(title: string | null | undefined): string | null {
  const match = /^Group: (\S+)$/.exec(title ?? "");
  return match && ROOM.test(match[1]!) ? match[1]! : null;
}
