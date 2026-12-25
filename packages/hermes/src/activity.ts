import { z } from "zod";

import type { HermesApi } from "./api";
import { labelSigned, personParts, readLabel, submissionAuthor } from "./authors";
import { BOT_CHAT_TITLE, isTopicRow, PERSON_CHAT_TITLE, PERSON_SOURCES } from "./chats";
import type { BotConnection } from "./connection";
import { hermesProfileSchema } from "./schemas";

// What the roster reads about each Bot: the sessions Hermes runs for it right now, its own row of
// `profiles.list` (which on the shared gateway carries session previews only for the profile the
// connection belongs to), its section, and its Bot Chat's stored text for search.

const sessionPreviewSchema = z.object({
  id: z.string(),
  title: z.string().nullish(),
  preview: z.string().nullish(),
  started_at: z.number().nullish(),
  last_active: z.number().nullish(),
  message_count: z.number().nullish(),
});

const rosterProfileSchema = hermesProfileSchema.extend({
  /** The newest conversation that is not a worker run. */
  last_session: sessionPreviewSchema.nullish(),
  /** The newest task or tool worker run; a fresh `last_active` means the Bot is working on one. */
  worker_session: z
    .object({
      id: z.string(),
      source: z.string().nullish(),
      /** A task worker's run is titled after its task. */
      title: z.string().nullish(),
      last_active: z.number().nullish(),
    })
    .nullish(),
  /** The Bot Chat, found by its title on the Hermes side. */
  canonical_session: sessionPreviewSchema.extend({ resolved_id: z.string().nullish() }).nullish(),
  ui_meta_revisions: z.record(z.string(), z.number()).nullish(),
});
export type RosterProfile = z.infer<typeof rosterProfileSchema>;

/** A profile's own row of `profiles.list`, read on its own connection; null when Hermes omits it. */
export async function readRosterProfile(bot: BotConnection): Promise<RosterProfile | null> {
  const { profiles } = await bot.call(
    "profiles.list",
    { include_sessions: true },
    z.object({ profiles: z.array(rosterProfileSchema) }),
  );
  return profiles.find((row) => row.name === bot.profile) ?? null;
}

const activeListSchema = z.object({
  sessions: z.array(
    z.object({
      id: z.string(),
      title: z.string().nullish(),
      source: z.string().nullish(),
      // working | waiting | starting | idle at the installed version; anything newer reads as idle.
      status: z.string(),
      last_active: z.number().nullish(),
    }),
  ),
});

/** One session Hermes runs for a profile right now. */
export interface ActiveSession {
  id: string;
  /** The Bot Chat (by its title), as opposed to a routine run, a task or another app's chat. */
  botChat: boolean;
  /** A person's own main conversation (by its title). */
  personChat: boolean;
  status: "working" | "waiting" | "idle";
  source: string | null;
  /** Hermes's title for it; a routine run has none, a group member's copy is `Group: <room id>`. */
  title: string | null;
}

/** The profile's live sessions and their state (`session.active_list`, served by the gateway). */
export async function activeSessions(bot: BotConnection): Promise<ActiveSession[]> {
  const { sessions } = await bot.call("session.active_list", {}, activeListSchema);
  return sessions.map((row) => ({
    id: row.id,
    botChat: row.title === BOT_CHAT_TITLE,
    personChat: PERSON_CHAT_TITLE.test(row.title ?? ""),
    // A turn admitted but not yet started is already work in progress.
    status:
      row.status === "waiting"
        ? "waiting"
        : row.status === "working" || row.status === "starting"
          ? "working"
          : "idle",
    source: row.source ?? null,
    title: row.title?.trim() || null,
  }));
}

// ── Sections ────────────────────────────────────────────────────────────────
// A Bot's section lives where Hermes Bot Mode keeps it, on the Bot: ui_meta['hermes-bots'] with
// sectionId and sectionName, so every app reading Bot Mode files it the same way. The list of
// sections, in the order they were made, is Novogent's own record on the main profile
// (ui_meta['novogent-sections']); each person's order of them is part of their appearance in
// Novogent's database. The records are written through `profiles.configureProfile`, the one owner
// of ui_meta's compare-and-swap.

const BOT_MODE_KEY = "hermes-bots";
const SECTION_LIST_KEY = "novogent-sections";

export interface SectionRef {
  id: string;
  name: string;
}

/** A profile row that may carry ui_meta. */
type UiMetaRow = { ui_meta?: Record<string, unknown> | null } | null;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/** The section a Bot is filed under; the name is empty when only the id was written. */
export function sectionPlacement(row: UiMetaRow): { id: string; name: string } | null {
  const meta = record(row?.ui_meta?.[BOT_MODE_KEY]);
  const id = text(meta?.sectionId);
  return id ? { id, name: text(meta?.sectionName) } : null;
}

/** The section list kept on the main profile. Malformed or repeated entries are skipped. */
export function sectionList(row: UiMetaRow): SectionRef[] {
  const raw = row?.ui_meta?.[SECTION_LIST_KEY];
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: SectionRef[] = [];
  for (const entry of raw) {
    const id = text(record(entry)?.id);
    const name = text(record(entry)?.name);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name });
  }
  return out;
}

/**
 * The ui_meta records that file a Bot on `section`, or take it off any (null), merged over what it
 * holds. The name rides with the id so another app can rebuild a section it never made; the Bot
 * Mode record is removed when nothing else is in it, so filing alone never leaves the marker behind.
 */
export function placementRecords(
  row: UiMetaRow,
  section: SectionRef | null,
): Record<string, unknown> {
  const {
    sectionId: _id,
    sectionName: _name,
    ...rest
  } = record(row?.ui_meta?.[BOT_MODE_KEY]) ?? {};
  if (section)
    return { [BOT_MODE_KEY]: { ...rest, sectionId: section.id, sectionName: section.name } };
  return { [BOT_MODE_KEY]: Object.keys(rest).length > 0 ? rest : null };
}

/** The ui_meta record of the section list, as `change` makes it from the stored one. */
export function sectionListRecords(
  row: UiMetaRow,
  change: (stored: SectionRef[]) => SectionRef[],
): Record<string, unknown> {
  const next = change(sectionList(row));
  return { [SECTION_LIST_KEY]: next.length > 0 ? next : null };
}

/** Hermes does not take profile writes here: `profiles.configure` is not served. */
export class ProfileWritesUnavailable extends Error {
  override name = "ProfileWritesUnavailable";
}

/** Hermes kept a ui_meta record changed by someone else on every try. */
export class ProfileWriteConflict extends Error {
  override name = "ProfileWriteConflict";
}

// ── Search ──────────────────────────────────────────────────────────────────

/** SQLite's flag, which some rows carry as 0 or 1. */
const archivedSchema = z.union([z.boolean(), z.number()]).nullish();

const searchSchema = z.object({
  results: z.array(
    z.object({
      id: z.string().nullish(),
      session_id: z.string().nullish(),
      title: z.string().nullish(),
      source: z.string().nullish(),
      last_active: z.number().nullish(),
      archived: archivedSchema,
    }),
  ),
});

const recentSchema = z.object({
  sessions: z.array(
    z.object({
      id: z.string(),
      title: z.string().nullish(),
      source: z.string().nullish(),
      last_active: z.number().nullish(),
      started_at: z.number().nullish(),
      archived: archivedSchema,
    }),
  ),
});

/** A passage as Novogent's plugin gives it (`dashboard/search_routes.py`). */
const passageSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  source: z.string().nullable(),
  role: z.enum(["user", "assistant"]),
  snippet: z.string(),
  at: z.number().nullable(),
  /** How the whole message starts, where the label it was stored with stands. */
  start: z.string(),
  submissions: z.array(z.string()),
});

/** Who wrote a person's message, as its stored label and its submissions name them. */
export interface PassageWriter {
  name: string | null;
  /** Author ids (`person:<user id>`); none for a message Novogent did not send. */
  ids: string[];
}

/** A passage of a Bot's chat that matched; `snippet` marks matches with `>>>` and `<<<`. */
export interface ChatSearchHit {
  /** The topic it is in, or null for the Bot Chat. */
  topic: { id: string; title: string | null } | null;
  snippet: string;
  role: "user" | "assistant";
  /** Null for the Bot's own messages. */
  writer: PassageWriter | null;
  /** When it was written, in seconds since the epoch. */
  at: number | null;
}

/** Which passages a search wants; times in seconds, `before` left out. */
interface PassageFilter {
  role?: "user" | "assistant" | undefined;
  after?: number | undefined;
  before?: number | undefined;
}

/** A titled topic a search may be for. */
export interface TitledTopic {
  topic: { id: string; title: string };
  archived: boolean;
  /** Seconds since the epoch, when Hermes knows it. */
  at: number | null;
}

export interface ChatSearch {
  hits: ChatSearchHit[];
  topics: TitledTopic[];
}

type Asks = Pick<HermesApi, "request">;

/**
 * Full-text search of one Bot's Bot Chat and topics, newest first, with up to three passages of
 * each writer in a chat, through Novogent's plugin: Hermes's own route gives one passage a chat and
 * takes neither a writer nor a date. Routine runs, messaging chats and group seats are left out.
 */
async function searchPassages(
  api: Asks,
  profile: string,
  query: string,
  filter: PassageFilter = {},
): Promise<ChatSearchHit[]> {
  const { passages } = await api.request("POST", "/api/plugins/novogent/search/passages", {
    body: { profile, query, sources: [...PERSON_SOURCES], ...filter },
    schema: z.object({ passages: z.array(passageSchema) }),
  });
  return passages.flatMap((row): ChatSearchHit[] => {
    const botChat = row.title === BOT_CHAT_TITLE;
    if (!botChat && !isTopicRow({ id: row.id, title: row.title, source: row.source })) return [];
    return [
      {
        topic: botChat ? null : { id: row.id, title: row.title?.trim() || null },
        snippet: row.snippet,
        role: row.role,
        writer: row.role === "user" ? writerOf(row.start, row.submissions) : null,
        at: row.at,
      },
    ];
  });
}

function writerOf(start: string, submissions: readonly string[]): PassageWriter {
  const label = readLabel(personParts(labelSigned(start, submissions[0])));
  const ids = submissions.flatMap((each) => submissionAuthor(each) ?? []);
  return { name: label?.name ?? null, ids: [...new Set(ids)] };
}

/**
 * The topics whose titles are left for the caller to match: the latest hundred, archived ones too,
 * and older ones Hermes found. Hermes compares titles with SQL `LIKE`, which misses "İzin" for
 * "izin".
 */
async function searchTitles(api: Asks, profile: string, query: string): Promise<TitledTopic[]> {
  // The sources a person's chats are made from, so Hermes spends its limit on them alone. It is
  // Hermes's highest, because the chats of the Bot's other people are taken out only afterwards.
  const scope = { limit: 100, sources: [...PERSON_SOURCES].join(",") };
  const [{ results }, { sessions }] = await Promise.all([
    api.request("GET", "/api/sessions/search", {
      profile,
      query: { q: query, ...scope },
      schema: searchSchema,
    }),
    api.request("GET", "/api/sessions", {
      profile,
      query: { ...scope, archived: "include", order: "recent" },
      schema: recentSchema,
    }),
  ]);
  const topics = new Map<string, TitledTopic>();
  for (const row of [...sessions, ...results]) {
    const id = row.id ?? ("session_id" in row ? row.session_id : null);
    const title = row.title?.trim();
    if (!id || !title || topics.has(id) || PERSON_CHAT_TITLE.test(title)) continue;
    if (!isTopicRow({ id, title, source: row.source })) continue;
    const started = "started_at" in row ? row.started_at : null;
    topics.set(id, {
      topic: { id, title },
      archived: Boolean(row.archived),
      at: row.last_active ?? started ?? null,
    });
  }
  return [...topics.values()];
}

/**
 * The passages of one Bot's chats, and the topics to match by title. A title has no writer and no
 * day it was written, so a search for one of those asks for passages alone.
 */
export async function searchChats(
  api: Asks,
  profile: string,
  query: string,
  filter: PassageFilter = {},
): Promise<ChatSearch> {
  const narrowed = Object.values(filter).some((value) => value !== undefined);
  const [hits, topics] = await Promise.all([
    searchPassages(api, profile, query, filter),
    narrowed ? [] : searchTitles(api, profile, query),
  ]);
  return { hits, topics };
}
