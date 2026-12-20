import { user } from "@novogent/db/schema/auth";
import {
  storedToolCall,
  submissionAuthor,
  type BotConnection,
  type TranscriptPage,
  type TranscriptRow,
} from "@novogent/hermes";
import {
  call,
  isProcedure,
  isStartWithMiddlewares,
  ORPCError,
  ValidationError,
  type AnyMiddleware,
  type AnyProcedure,
  type AnyRouter,
} from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { scanMark, secretMark, type ScanMark, type SecretMark } from "./company/decision-mark";
import { ToolRefusal } from "./company/desk";
import type { Context, Person, ServerContext } from "./context";
import { personProcedure, signedInProcedure, superadminProcedure } from "./index";
import { scanEndOf, secretAnswerOf } from "./live/mapping";
import { appRouter } from "./routers";
import { whatsAppModeSchema } from "./schemas/messaging";
import {
  SCAN_ACTIONS,
  SCAN_APPS,
  scanFailureSchema,
  type ScanAction,
  type ScanEnd,
  type ScanLink,
  type ScanRequest,
  type ScanStart,
} from "./schemas/scan-requests";
import { SECRET_MARK, secretRefusal, SOME_SECRETS } from "./schemas/secret";
import {
  SECRET_FIELDS_MAX,
  secretActionSchema,
  secretAskedFieldSchema,
  type SecretAction,
  type SecretOutcome,
  type SecretRequest,
} from "./schemas/secret-requests";

// A Bot reads and changes Novogent through the same procedures people call from the apps: the plugin
// finds them by words (`find_novogent_action`) and runs one by name (`run_novogent_action`). A value
// only a person gives (a field its schema marks secret) never comes from a Bot's input: the Bot
// asks for it with `request_secret`, and the person's own device sends it with their sign-in. A
// code only a person's phone scans is the same: the Bot asks with `request_scan`, and the person's
// own device starts the link and shows the code.

/** What a Bot needs to run an action: who must have asked for it. */
export type ActionAccess = "anyone" | "person" | "owner";

/** One action a Bot can find: the procedure's dotted name, what its area holds and its input. */
export interface BotAction {
  name: string;
  area: string;
  access: ActionAccess;
  /** The input as JSON Schema; null for an action that takes none. */
  input: unknown;
  /**
   * The input's secret fields by dotted path, which a Bot never fills; `values.*` for a record whose
   * procedure says per key which values are secrets. Absent for an action with none.
   */
  secrets?: string[];
}

/** One line per router, in English, for the Bot that searches them; a new router needs its line. */
const AREAS: Record<keyof typeof appRouter, string> = {
  access: "Whether this installation lets new accounts in and needs the owner code.",
  backups:
    "The installation's backups: turn on or off, schedule, how many to keep, folder, run now, list what can be restored, restore one (the owner's recovery key comes through request_secret).",
  actions: "What each Bot did: its recent tool calls.",
  abilities:
    "A Bot's skills, toolsets and Hermes plugins: list, turn on or off, always use a skill, write, change or remove one, turn it on for other Bots, install from the hub, set up the service a toolset needs (web search, browser, video) with its keys.",
  apps: "Apps (MCP connections) a Bot uses: add, sign in, turn on or off, remove.",
  bots: "Bot chats: history, stop a reply, processes, slash commands, goal control, how a busy Bot takes new messages.",
  topics: "A Bot's topics (side chats): list, create, rename, archive, pin.",
  capabilities: "Which Novogent modules the company's Hermes plugin provides.",
  checkpoints:
    "File snapshots of a Bot's chat: list them, read how the files differ now, put files back.",
  invitations: "Invitations for new people to join the installation.",
  memory: "A Bot's built-in memory and how it learns: list, edit, forget, learning switches.",
  passwords: "The password vault Bots sign in with: entries, sources, keys, lock and unlock.",
  pins: "Pinned chat messages.",
  roster: "The Bots of the company: search, create, rename, remove, restore.",
  routines:
    "Routines (scheduled jobs) of each Bot and webhooks that start them: create, change, run now, turn on or off.",
  accounts:
    "Model accounts and keys: default and helper models, sign-ins, keys, fallbacks, servers, pictures.",
  localModels: "Models running on this machine: install the engine, download, use.",
  settings:
    "The server, Hermes updates, the person's own appearance and picture, release notes, diagnostics.",
  cards: "Cards Bots raise on the Hub: rate, postpone, done, restore.",
  lookout:
    "Side notes a person sees beside a Bot's chat after its longer work: the note showing, its explanation, the person's answer. People only.",
  templates: "Bot templates: share a Bot as a template, read and install one.",
  transfer: "Export the company's settings as a file, hand the installation to another owner.",
  files: "The company's working folder: list, read and write text, move, remove, restore, search.",
  pages: "How the pages Bots draw in replies come out on a person's screen. People only.",
  botAdmin:
    "One Bot's identity and setup: create, name, title, colour, avatar, instructions, how it answers, duplicate, delete, export.",
  models: "Which model each Bot uses and how hard it thinks.",
  setup:
    "Whether the installation's first setup is done, and how ready the whole installation is (setup.readiness): each capability's state (model, Bots' models, tools, memory, remote access, backups, the owner's phone, company, Hermes update, messaging apps, voice, a Bot's computer), what is missing, the action that fixes it and whose input it needs.",
  messaging:
    "Messaging apps (Telegram, WhatsApp, Slack, Discord and every other platform Hermes offers): connect, settings, people allowed to message Bots, the gateway.",
  computer:
    "A Bot's own computer and screen: status, start, stop, whether its browser opens there, set up.",
  notifications:
    "The person's notifications: devices, per-Bot and per-routine levels, quiet hours.",
  voice: "Voices Bots speak with and how speech is heard.",
  groups: "Group chats of several Bots: create, set up, rename, remove, approve, continue.",
  hermesSettings:
    "Any setting of a Bot's Hermes config no other action covers (compression, delegation, browser, web, checkpoints, display, time zone and the rest): list with Hermes's types and values, set one, undone from the change log.",
  company:
    "The company: look and logo, operating policy, change log and undo, decisions and escalations, Bot tools.",
  budget: "Budgets: the company's and each Bot's monthly limit, usage, resume a stopped Bot.",
  goals: "Company goals and projects: save, archive.",
  organization: "The organization chart: who reports to whom.",
  hub: "The Hub: cards blocked on a person and the work in progress.",
  board: "The Kanban board: create, move, assign and edit cards.",
  reports: "Reports Bots publish and the weekly scorecard.",
  live: "The live stream an open app follows.",
  remoteAccess: "How people reach this installation from outside (tunnel or private network).",
  secrets: "The cards a person types a secret on when a Bot asks with request_secret.",
  scans:
    "The cards a person scans a code on with their phone (linking WhatsApp or Telegram) when a Bot asks with request_scan.",
  views:
    "Views for replies: HTML pages registered once that every Bot draws a reply's data with (a ```view <name> fence): list with their data's JSON Schema, read a version's page, save, remove.",
  healthCheck: "Whether the server answers.",
  privateData: "The caller as the server sees them.",
};

/** Actions a Bot cannot run, with the reason it reads; every other procedure is open to Bots. */
const NOT_FOR_BOTS: Record<string, string> = {
  "bots.events": "It follows a chat live; read its history with bots.history instead.",
  "groups.events": "It follows a group live; read its history with groups.history instead.",
  "backups.newKey":
    "It shows a recovery key only the owner may see and keep, and backups made after it open only with that key; the owner makes it in Settings, Backups.",
};
const SIGNED_IN_ONLY =
  "Only a person on their own device does this: it writes in their name or holds their sign-in.";
const TAKES_A_FILE = "It takes a file from a person's device.";

/** How long a run waits for an action that streams its progress, under Hermes's tool deadline. */
const RUN_MS = 300_000;
/** The most of a result a Bot reads back, in characters of JSON. */
const RESULT_MAX = 24_000;
/** How many of a stream's last events the result keeps. */
const EVENTS_KEPT = 20;

/** An action a Bot runs, with the output's secret fields its result shows hidden; or why it cannot. */
type Entry =
  | { action: BotAction; procedure: AnyProcedure; hides: readonly string[] }
  | { name: string; refusal: string };

/** Who must ask for a procedure, from the builder it starts with; a public one is anyone's. */
const accessOf = (procedure: AnyProcedure): ActionAccess | "signed-in" => {
  const has = (builder: { "~orpc": { middlewares: readonly AnyMiddleware[] } }) =>
    isStartWithMiddlewares(procedure["~orpc"].middlewares, builder["~orpc"].middlewares);
  if (has(signedInProcedure)) return "signed-in";
  if (has(superadminProcedure)) return "owner";
  return has(personProcedure) ? "person" : "anyone";
};

const areas: Readonly<Record<string, string>> = AREAS;

/** The input as JSON Schema, null for none; throws for an input JSON cannot carry (a file). */
function inputOf(procedure: AnyProcedure): unknown {
  const schema = procedure["~orpc"].inputSchema;
  if (!schema) return null;
  if (!(schema instanceof z.ZodType)) throw new Error("not a zod schema");
  // zod writes a file as a binary string, which a Bot's JSON cannot carry; dates and custom types throw.
  const json = z.toJSONSchema(schema, {
    io: "input",
    override: (ctx) => {
      if (ctx.zodSchema._zod.def.type === "file") throw new Error("a file input");
    },
  });
  delete json.$schema;
  return json;
}

type Json = Record<string, unknown>;

/** What a Bot's result shows in place of a secret the action returns to the person who asked. */
const HIDDEN_SECRET = "[hidden: a person sees it in the app]";

/** The output's fields marked secret, by dotted path, which a Bot's result shows hidden. */
function outputSecretsOf(procedure: AnyProcedure): string[] {
  const schema = procedure["~orpc"].outputSchema;
  if (!(schema instanceof z.ZodType)) return [];
  // An output may hold what JSON Schema cannot (a file, a date); those parts carry no mark.
  return secretFields(z.toJSONSchema(schema, { io: "output", unrepresentable: "any" })).fixed;
}

/** `value` with the secret at `keys` replaced, copying only the objects on the way to it. */
function hiddenAt(value: unknown, keys: readonly string[]): unknown {
  const [key, ...rest] = keys;
  if (key === undefined || !isJson(value) || !Object.hasOwn(value, key)) return value;
  const inner = value[key];
  return {
    ...value,
    [key]: rest.length > 0 ? hiddenAt(inner, rest) : filled(inner) ? HIDDEN_SECRET : inner,
  };
}

const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** How deep a schema is followed; a schema that refers to itself ends here. */
const SCHEMA_DEPTH = 16;
const BRANCHES = ["anyOf", "oneOf", "allOf"] as const;

/** A JSON Schema node, with a reference into the schema's own definitions followed. */
function nodeOf(schema: unknown, root: unknown): Json | null {
  if (!isJson(schema)) return null;
  const ref = typeof schema.$ref === "string" ? /^#\/\$defs\/(.+)$/.exec(schema.$ref) : null;
  if (!ref?.[1]) return schema;
  const defs = isJson(root) ? root.$defs : null;
  const named = isJson(defs) ? defs[ref[1]] : null;
  return isJson(named) ? named : null;
}

const branchesOf = (node: Json): unknown[] =>
  BRANCHES.flatMap((key) => (Array.isArray(node[key]) ? node[key] : []));

/** The secret fields of an input: those marked outright, and the records marked per key. */
interface SecretFields {
  fixed: string[];
  open: string[];
}

function secretFields(schema: unknown): SecretFields {
  const fixed = new Set<string>();
  const open = new Set<string>();
  const walk = (inner: unknown, path: string[], depth: number) => {
    const node = nodeOf(inner, schema);
    if (!node || depth > SCHEMA_DEPTH) return;
    if (node[SECRET_MARK] === true) fixed.add(path.join("."));
    else if (node[SECRET_MARK] === SOME_SECRETS) open.add(path.join("."));
    else {
      for (const branch of branchesOf(node)) walk(branch, path, depth + 1);
      if (isJson(node.properties))
        for (const [key, next] of Object.entries(node.properties))
          walk(next, [...path, key], depth + 1);
    }
  };
  walk(schema, [], 0);
  // A secret that is the whole input, or sits in a list, has no path a card could name.
  return { fixed: [...fixed].filter(Boolean), open: [...open].filter(Boolean) };
}

const filled = (value: unknown) => value !== undefined && value !== null && value !== "";

/** Whether a union's branch is another kind than the value's: its constant field differs. */
function otherBranch(node: Json, value: unknown): boolean {
  if (!isJson(value) || !isJson(node.properties)) return false;
  return Object.entries(node.properties).some(
    ([key, inner]) => isJson(inner) && "const" in inner && value[key] !== inner.const,
  );
}

/** The marked fields `value` fills, by dotted path. An empty value fills none: it keeps what is saved. */
function filledSecrets(schema: unknown, value: unknown): string[] {
  const found = new Set<string>();
  const walk = (inner: unknown, at: unknown, path: string[], depth: number) => {
    const node = nodeOf(inner, schema);
    if (!node || depth > SCHEMA_DEPTH || !filled(at)) return;
    if (node[SECRET_MARK] === true) {
      found.add(path.join(".") || "input");
      return;
    }
    for (const branch of branchesOf(node)) {
      const next = nodeOf(branch, schema);
      if (next && !otherBranch(next, at)) walk(next, at, path, depth + 1);
    }
    if (isJson(at) && isJson(node.properties))
      for (const [key, next] of Object.entries(node.properties))
        if (Object.hasOwn(at, key)) walk(next, at[key], [...path, key], depth + 1);
    if (Array.isArray(at) && node.items)
      for (const item of at) walk(node.items, item, path, depth + 1);
  };
  walk(schema, value, [], 0);
  return [...found];
}

/** Whether a card may ask for `name`: a field marked secret, or a key of a record marked per key. */
function askable(fields: SecretFields, name: string): boolean {
  if (fields.fixed.includes(name)) return true;
  const cut = name.lastIndexOf(".");
  return cut > 0 && fields.open.includes(name.slice(0, cut));
}

/** Every procedure of a router by its dotted name: an action a Bot runs, or why it cannot. */
export function actionsOf(router: AnyRouter): Map<string, Entry> {
  const found = new Map<string, Entry>();
  const walk = (inner: AnyRouter, path: string[]) => {
    if (isProcedure(inner)) {
      const name = path.join(".");
      const area = areas[path[0] ?? ""] ?? "";
      const access = accessOf(inner);
      if (NOT_FOR_BOTS[name]) found.set(name, { name, refusal: NOT_FOR_BOTS[name] });
      else if (access === "signed-in") found.set(name, { name, refusal: SIGNED_IN_ONLY });
      else {
        try {
          const input = inputOf(inner);
          const { fixed, open } = secretFields(input);
          const secrets = [...fixed, ...open.map((path) => `${path}.*`)];
          const action = { name, area, access, input, ...(secrets.length ? { secrets } : {}) };
          found.set(name, { action, procedure: inner, hides: outputSecretsOf(inner) });
        } catch {
          found.set(name, { name, refusal: TAKES_A_FILE });
        }
      }
      return;
    }
    for (const [key, next] of Object.entries(inner)) walk(next as AnyRouter, [...path, key]);
  };
  walk(router, []);
  return found;
}

let entries: Map<string, Entry> | null = null;

/** Every procedure of the API by its dotted name, read once. */
function catalog(): Map<string, Entry> {
  entries ??= actionsOf(appRouter);
  return entries;
}

/** The names a Bot cannot run, with why; a test keeps the list to procedures that exist. */
export const notForBots = (): readonly string[] => Object.keys(NOT_FOR_BOTS);

const wordsOf = (text: string): string[] =>
  text
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1);

/** The keys and descriptions of a JSON Schema, for matching words against an action's input. */
function schemaText(schema: unknown): string {
  if (!schema || typeof schema !== "object") return "";
  const parts: string[] = [];
  for (const [key, value] of Object.entries(schema)) {
    if (key === "properties" && value && typeof value === "object")
      parts.push(...Object.keys(value));
    if (key === "description" && typeof value === "string") parts.push(value);
    if (value && typeof value === "object") parts.push(schemaText(value));
  }
  return parts.join(" ");
}

export const findActionArgs = z.object({
  words: z.string().trim().max(200).default(""),
});

/**
 * The actions that match the most of `words`, with their inputs; without words, every area with
 * the names of its actions. Actions a Bot cannot run are named with the reason.
 */
export function findActions(args: z.infer<typeof findActionArgs>): Record<string, unknown> {
  const all = [...catalog().values()];
  const query = [...new Set(wordsOf(args.words))];
  if (query.length === 0) {
    const areas: Record<string, { about: string; actions: string[] }> = {};
    for (const entry of all) {
      if (!("action" in entry)) continue;
      const area = entry.action.name.split(".")[0] ?? "";
      areas[area] ??= { about: entry.action.area, actions: [] };
      areas[area].actions.push(entry.action.name);
    }
    return {
      areas,
      message: "Call again with words from the area or action you need to see its input.",
    };
  }
  const scored = all
    .map((entry) => {
      const text =
        "action" in entry
          ? `${entry.action.name} ${entry.action.area} ${schemaText(entry.action.input)}`
          : entry.name;
      const words = wordsOf(text);
      const score = query.filter((q) =>
        words.some((w) => w.startsWith(q) || q.startsWith(w)),
      ).length;
      // The name's own words count twice, so `backups schedule` finds backups.setSchedule first.
      const named = query.filter((q) =>
        wordsOf("action" in entry ? entry.action.name : entry.name).some((w) => w.startsWith(q)),
      ).length;
      return { entry, score: score + named };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
  return {
    actions: scored.map(({ entry }) =>
      "action" in entry ? entry.action : { name: entry.name, unavailable: entry.refusal },
    ),
    message:
      scored.length === 0
        ? "Nothing matches; call with no words to see every area."
        : "Run one with run_novogent_action and an input that follows its schema. A field listed " +
          "under `secrets` is never yours to fill and never asked for in chat: call request_secret " +
          "and the person types it on a card.",
  };
}

export const runActionArgs = z.object({
  action: z.string().trim().min(1).max(100),
  input: z.unknown().optional(),
});

/**
 * The account id of the person whose message started the running turn: `running` is the submission
 * Hermes names as that turn's start, and it counts only while it is also the newest message row's.
 * The newest row alone names whoever wrote before a hidden turn, whose row Hermes leaves out. Null
 * for that turn, a routine, a card, another Bot, a messaging app, and once another message joined.
 */
export function turnAuthor(rows: readonly TranscriptRow[], running: string | null): string | null {
  const latest = rows
    .filter((row) => row.role === "user")
    .sort((a, b) => (a.row_id ?? 0) - (b.row_id ?? 0))
    .at(-1);
  const meta = z.object({ submission_id: z.string() }).safeParse(latest?.display_metadata);
  const author =
    meta.success && meta.data.submission_id === running ? submissionAuthor(running) : null;
  return author ? author.slice("person:".length) : null;
}

/** How far back the turn's message is looked for: pages of the transcript's newest rows. */
const TURN_PAGES = 20;
const TURN_PAGE_ROWS = 100;

/**
 * The transcript's rows from the newest back to the page holding the newest message. A turn of many
 * tool calls puts its message far behind the newest rows, so one page of them would miss it.
 */
export async function rowsToNewestMessage(
  read: (cursor?: string) => Promise<TranscriptPage>,
): Promise<TranscriptRow[]> {
  const rows: TranscriptRow[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < TURN_PAGES; page += 1) {
    const got = await read(cursor);
    rows.push(...got.rows);
    if (got.rows.some((row) => row.role === "user") || !got.nextCursor) break;
    cursor = got.nextCursor;
  }
  return rows;
}

/** What `turnPerson` reads of a Bot's connection to Hermes. */
type TurnChat = Pick<BotConnection, "runningSubmission" | "transcript">;

/**
 * The person whose message started the turn `session` runs now; null when none did, and whenever
 * that cannot be established: an unread chat, or a session that is no chat people write in.
 */
export async function turnPerson(
  server: {
    db: ServerContext["db"];
    hermes: () => Promise<{ bot(profile: string): TurnChat }>;
  },
  profile: string,
  session: string | null,
): Promise<Person | null> {
  if (!session) return null;
  let id: string | null;
  try {
    const bot = (await server.hermes()).bot(profile);
    // Asked first, as the call arrives: a call no person's turn made ends here, nothing read.
    const running = await bot.runningSubmission(session);
    if (!running || !submissionAuthor(running)) return null;
    const rows = await rowsToNewestMessage((cursor) =>
      bot.transcript(session, { limit: TURN_PAGE_ROWS, ...(cursor ? { cursor } : {}) }),
    );
    id = turnAuthor(rows, running);
  } catch {
    return null;
  }
  if (!id) return null;
  const [found] = await server.db.select().from(user).where(eq(user.id, id));
  return found ?? null;
}

/**
 * Runs one action as the calling Bot, with the authority of the person whose message started its
 * turn, or of no person; its changes are recorded under the Bot. A refusal names what to change.
 */
export async function runAction(
  server: ServerContext,
  caller: { profile: string; person: Person | null },
  args: z.infer<typeof runActionArgs>,
): Promise<Record<string, unknown>> {
  const entry = catalog().get(args.action);
  if (!entry)
    throw new ToolRefusal(
      `No action named ${args.action}. Find it with find_novogent_action first.`,
    );
  if (!("action" in entry)) throw new ToolRefusal(`${args.action}: ${entry.refusal}`);
  const secrets = filledSecrets(entry.action.input, args.input);
  if (secrets.length > 0) throw new ToolRefusal(`${args.action}: ${secretRefusal(secrets)}`);
  // A link whose code nobody sees would only wait for a scan that never comes.
  if (isScanAction(args.action))
    throw new ToolRefusal(
      `${args.action} shows a code a person scans with their phone. Call request_scan with this ` +
        "action and its input: a card in the chat shows the code and you are told how it went.",
    );
  const { person } = caller;
  const context: Context = { ...server, session: null, bot: caller };
  const signal = AbortSignal.timeout(RUN_MS);
  let result: unknown;
  try {
    result = await call(entry.procedure, args.input ?? (entry.action.input ? {} : undefined), {
      context,
      signal,
      path: args.action.split("."),
    });
    if (isAsyncIterable(result)) result = await drain(result, signal);
  } catch (error) {
    throw new ToolRefusal(refusalOf(args.action, entry.action.access, person, error));
  }
  const shown = entry.hides.reduce((at, path) => hiddenAt(at, path.split(".")), result);
  return {
    result: clipped(await readable(shown)),
    as: person ? `asked by ${person.name}` : "no person asked",
  };
}

/** The result with each file in it as its text when it is short text, else as what it is. */
async function readable(value: unknown): Promise<unknown> {
  if (value instanceof Blob) {
    const name = value instanceof File ? value.name : null;
    const text = /^(text\/|application\/(json|csv))/.test(value.type) && value.size <= RESULT_MAX;
    return text
      ? { file: name, text: await value.text() }
      : {
          file: name,
          type: value.type,
          bytes: value.size,
          note: "A file only a person's app opens.",
        };
  }
  if (Array.isArray(value)) return Promise.all(value.map(readable));
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const entries = await Promise.all(
      Object.entries(value).map(async ([key, inner]) => [key, await readable(inner)] as const),
    );
    return Object.fromEntries(entries);
  }
  return value;
}

function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return typeof value === "object" && value !== null && Symbol.asyncIterator in value;
}

/** Reads a stream of progress to its end, or until the run's time is up, keeping its last events. */
async function drain(stream: AsyncIterable<unknown>, signal: AbortSignal) {
  const events: unknown[] = [];
  try {
    for await (const event of stream) {
      events.push(event);
      if (events.length > EVENTS_KEPT) events.shift();
      if (signal.aborted) break;
    }
  } catch (error) {
    if (!signal.aborted) throw error;
  }
  return { events, finished: !signal.aborted };
}

function clipped(result: unknown): unknown {
  const json = JSON.stringify(result ?? null);
  if (json.length <= RESULT_MAX) return result ?? null;
  return {
    clipped: `${json.slice(0, RESULT_MAX)}…`,
    note: "The result was longer; ask for less (a page, a filter) to read the rest.",
  };
}

/** The refusal a Bot reads: who must ask for the action, or what the procedure answered. */
function refusalOf(
  name: string,
  access: ActionAccess,
  person: Person | null,
  error: unknown,
): string {
  if (error instanceof ORPCError) {
    if (error.code === "FORBIDDEN" && access === "owner")
      return person
        ? `${name}: only an owner of the installation changes this, and ${person.name} is not an owner. Ask the owners with the escalate tool and for_owner true: say in the title what you would do and for whom, and tell ${person.name} you asked. When an owner's yes arrives, run it in that turn.`
        : `${name}: only an owner of the installation changes this, while their own message asks you to.`;
    if (error.code === "FORBIDDEN" && !person && error.message) return `${name}: ${error.message}`;
    return `${name}: ${problemOf(error)}`;
  }
  return `${name} failed on the server; nothing more is known.`;
}

/** What a procedure answered when it refused: where its input does not fit, or its own error. */
function problemOf(error: ORPCError<string, unknown>): string {
  if (error.cause instanceof ValidationError) return misfitOf(error.cause.issues);
  return `${error.code}${error.message ? `: ${error.message}` : ""}`;
}

/** Where an input does not fit its schema, field by field. */
function misfitOf(
  issues: readonly {
    message: string;
    path?: readonly (PropertyKey | { key: PropertyKey })[] | undefined;
  }[],
): string {
  return `the input does not fit: ${issues
    .map((issue) => {
      const path = (issue.path ?? []).map((step) =>
        typeof step === "object" ? String(step.key) : String(step),
      );
      return `${path.join(".") || "input"}: ${issue.message}`;
    })
    .join("; ")}`;
}

export const requestSecretArgs = z.object({
  action: z.string().trim().min(1).max(100),
  /** The rest of the action's input: everything that is not a secret. */
  input: z.record(z.string(), z.unknown()).default({}),
  fields: z
    .array(secretAskedFieldSchema)
    .min(1)
    .max(SECRET_FIELDS_MAX)
    .refine((fields) => new Set(fields.map((field) => field.name)).size === fields.length, {
      message: "name each field once",
    }),
  reason: z.string().trim().min(1).max(300),
});
type SecretAsk = z.infer<typeof requestSecretArgs>;

const valueAt = (input: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((at, key) => (isJson(at) ? at[key] : undefined), input);

/**
 * The action a request names, or why a card cannot ask for it. The check reads only the request and
 * the catalog, so it answers the same when the Bot asks, when the card opens and when it is sent.
 */
function askedAction(
  actions: ReadonlyMap<string, Entry>,
  ask: SecretAsk,
): (Extract<Entry, { action: BotAction }> & { named: SecretAction }) | { problem: string } {
  const entry = actions.get(ask.action);
  if (!entry)
    return { problem: `No action named ${ask.action}. Find it with find_novogent_action first.` };
  if (!("action" in entry)) return { problem: `${ask.action}: ${entry.refusal}` };
  const fields = secretFields(entry.action.input);
  const plain = ask.fields.map((field) => field.name).filter((name) => !askable(fields, name));
  if (plain.length > 0)
    return {
      problem:
        `${ask.action}: ${plain.join(", ")} ${plain.length === 1 ? "is not a secret field" : "are not secret fields"} of it` +
        `${entry.action.secrets ? ` (its secrets: ${entry.action.secrets.join(", ")})` : ""}. ` +
        "A card asks only for secrets; pass everything else in input.",
    };
  // A record marked per key takes nothing from the Bot here: on the card's way in, its procedure
  // sees a person and no longer tells the Bot's values from theirs.
  const given = [
    ...filledSecrets(entry.action.input, ask.input),
    ...fields.open.filter((path) => {
      const at = valueAt(ask.input, path);
      return isJson(at) ? Object.keys(at).length > 0 : filled(at);
    }),
  ];
  if (given.length > 0)
    return {
      problem:
        `${ask.action}: leave ${given.join(", ")} out of input. The card fills what you list in ` +
        "fields; set a value that is not a secret with run_novogent_action in a call of its own.",
    };
  // The card names the action in the app's own words, and has a line for the listed ones only.
  const named = secretActionSchema.safeParse(ask.action);
  if (!named.success) return { problem: `${ask.action}: a card cannot ask for its secrets.` };
  return { ...entry, named: named.data };
}

/** Field names that hold an address even when the value names no scheme. */
const ADDRESS_KEY = /(url|uri|address|endpoint|host|hostname|origin)$/i;
const WEB_SCHEMES = new Set(["http:", "https:", "ws:", "wss:"]);

/** The host an address names; null for any other text. A bare host counts only under an address's name. */
function hostOf(value: string, addressed: boolean): string | null {
  const text = value.trim();
  if (!text || /\s/.test(text)) return null;
  const whole = URL.parse(text);
  if (whole && WEB_SCHEMES.has(whole.protocol)) return whole.host || null;
  if (!addressed || text.includes("://")) return null;
  return URL.parse(`https://${text}`)?.host || null;
}

/**
 * The hosts of the addresses a request's input carries, without the installation's own (`own`, its
 * origins): where the action sends what the person types. The server reads them from the call, so
 * a card names the place whatever the Bot wrote as its reason. Only fields the action's input
 * declares count: the action drops any other, so a host named there would only mislead.
 */
function hostsOf(schema: unknown, input: unknown, own: readonly string[]): string[] {
  const ours = new Set(own.map((origin) => URL.parse(origin)?.host));
  const found = new Set<string>();
  const walk = (inner: unknown, at: unknown, key: string, depth: number) => {
    const node = nodeOf(inner, schema);
    if (!node || depth > SCHEMA_DEPTH) return;
    if (typeof at === "string") {
      const host = hostOf(at, ADDRESS_KEY.test(key));
      if (host && !ours.has(host)) found.add(host);
      return;
    }
    for (const branch of branchesOf(node)) {
      const next = nodeOf(branch, schema);
      if (next && !otherBranch(next, at)) walk(next, at, key, depth + 1);
    }
    if (isJson(at)) {
      const declared = isJson(node.properties) ? node.properties : {};
      for (const [name, value] of Object.entries(at)) {
        const next = Object.hasOwn(declared, name) ? declared[name] : node.additionalProperties;
        walk(next, value, name, depth + 1);
      }
    }
    if (Array.isArray(at) && node.items)
      for (const item of at) walk(node.items, item, key, depth + 1);
  };
  walk(schema, input, "", 0);
  return [...found];
}

/**
 * A Bot's request for a secret: checked, and answered at once. The card shows where the call sits
 * in the chat, and the Bot hears how it went in a turn `answerSecret` starts.
 */
export function requestSecret(
  caller: { person: Person | null },
  args: SecretAsk,
): Record<string, unknown> {
  const asked = askedAction(catalog(), args);
  if ("problem" in asked) throw new ToolRefusal(asked.problem);
  const { person } = caller;
  const who = !person
    ? "whoever opens this chat in Novogent (no person's message started this turn; in a card's or a routine's own run nobody sees the card, so name what you need in your summary instead)"
    : asked.action.access === "owner" && person.superadmin !== true
      ? `an owner of the installation (${person.name} is not one, so tell them an owner types it in this chat)`
      : person.name;
  return {
    asked: true,
    message:
      `Asked. A card in this chat takes ${args.fields.length === 1 ? "the value" : "the values"} from ${who}, ` +
      `and you are told here how ${args.action} went. End your turn with one sentence on what the ` +
      "card is for. Never ask for the value in a message, and if one is typed into the chat, do " +
      "not use it: say it is no longer safe and should be replaced.",
  };
}

/**
 * The chat a Bot's request was made in (for a secret, for a scan), as its card's server side reads
 * it and writes to it.
 */
export interface RequestChat {
  /** What tells this chat from every other, for the requests answered in it. */
  key: string;
  /** One page of the chat's stored rows, the newest page first. */
  read(cursor?: string): Promise<TranscriptPage>;
  /**
   * Starts the turn that tells the Bot how it went, written in the name of the person who answered:
   * the turn runs with their rights, and its stored row is what marks the request answered.
   */
  tell(text: string): Promise<void>;
  /** The installation's own origins, which a card does not name as where a value goes. */
  origins: readonly string[];
}

/** The context of a person's own call from their device, which a card's answer runs with. */
type SignedInContext = Context & { session: NonNullable<Context["session"]> };

/** How far back a request's call is looked for: pages of the chat's newest rows. */
const REQUEST_PAGES = 5;

/** A Bot's request as a chat's stored rows hold it: the call's arguments and its last answer. */
interface StoredCall<A, E> {
  args: A;
  /** When the call was made, which tells it from an earlier call a provider gave the same id. */
  at: number | null;
  /** The last answer to it, from the turn that told the Bot; null while none was given. */
  answer: E | null;
}

/**
 * The call of `tool` a call id names in a chat's stored rows, read with `args`, and the newest
 * answer `answerOf` finds for it; null when the chat holds no such call.
 */
async function storedCall<A, E extends { call: string }>(
  chat: RequestChat,
  callId: string,
  tool: string,
  args: z.ZodType<A>,
  answerOf: (row: TranscriptRow) => E | null,
): Promise<StoredCall<A, E> | null> {
  let cursor: string | undefined;
  let answer: E | null = null;
  for (let page = 0; page < REQUEST_PAGES; page += 1) {
    const got = await chat.read(cursor);
    // Newest first: a provider that repeats a call id means its latest call, and an answer met on
    // the way back to a call is that call's.
    for (const row of got.rows.toReversed()) {
      const reported = answerOf(row);
      if (reported?.call === callId) answer ??= reported;
      const made = storedToolCall(row);
      if (made?.id !== callId || made.name !== tool) continue;
      const read = args.safeParse(made.args);
      return read.success ? { args: read.data, at: row.timestamp ?? null, answer } : null;
    }
    if (!got.nextCursor) break;
    cursor = got.nextCursor;
  }
  return null;
}

type StoredSecret = StoredCall<SecretAsk, SecretMark>;

const storedSecret = (chat: RequestChat, callId: string) =>
  storedCall(chat, callId, "request_secret", requestSecretArgs, secretAnswerOf);

// Whether a request was answered is read from the chat's stored rows. Hermes stores the turn that
// says so only after the turn running there, so until then this process remembers the answers the
// action took (`settling`), and holds a request while its answer is on its way in (`sending`).
const settling = new Set<string>();
const sending = new Set<string>();

const requestKey = (chat: RequestChat, callId: string, at: number | null = null) =>
  JSON.stringify([chat.key, callId, at]);

/** Whether the action took an answer to `stored` already. */
function isAnswered(chat: RequestChat, callId: string, stored: StoredSecret): boolean {
  const key = requestKey(chat, callId, stored.at);
  const done = stored.answer?.outcome === "done";
  if (done) settling.delete(key);
  return done || settling.has(key);
}

/** A request as its card shows it to `person`. */
export async function readSecretRequest(
  chat: RequestChat,
  callId: string,
  person: Person,
  actions: ReadonlyMap<string, Entry> = catalog(),
): Promise<SecretRequest> {
  const stored = await storedSecret(chat, callId);
  const asked = stored ? askedAction(actions, stored.args) : null;
  if (!stored || !asked || "problem" in asked) return { state: "missing" };
  if (isAnswered(chat, callId, stored)) return { state: "answered" };
  const ask = stored.args;
  return {
    state: "waiting",
    action: asked.named,
    hosts: hostsOf(asked.action.input, ask.input, chat.origins),
    reason: ask.reason,
    fields: ask.fields,
    allowed: asked.action.access !== "owner" || person.superadmin === true,
    refused: stored.answer?.outcome === "refused",
  };
}

/** `text` with every value a person typed cut out of it, so no reply or turn repeats one. */
function scrubbed(text: string, values: readonly string[]): string {
  const cuts = [...new Set(values.flatMap((value) => [value, value.trim()]))]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  return cuts.reduce((at, cut) => at.replaceAll(cut, "[secret]"), text);
}

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** The Bot's input with each value a person typed at its field's path. */
function merged(input: Json, values: Readonly<Record<string, string>>): Json {
  const out = structuredClone(input);
  for (const [path, value] of Object.entries(values)) {
    const keys = path.split(".");
    const last = keys.pop();
    if (!last || [...keys, last].some((key) => UNSAFE_KEYS.has(key))) continue;
    let at = out;
    for (const key of keys) {
      const next = at[key];
      if (isJson(next)) at = next;
      else {
        const made: Json = {};
        at[key] = made;
        at = made;
      }
    }
    at[last] = value;
  }
  return out;
}

/**
 * Runs the action a request names with the values a person typed, as that person: the action's own
 * builder decides whether they may. The call and its input come from the chat's stored rows, never
 * from the client, and the values go nowhere but into the action: the Bot is told only how it went,
 * in a turn written in the person's name, which the chat shows as an event and never as its words.
 */
export async function answerSecret(
  context: SignedInContext,
  chat: RequestChat,
  answer: { callId: string; values: Readonly<Record<string, string>> },
  actions: ReadonlyMap<string, Entry> = catalog(),
): Promise<SecretOutcome> {
  const held = requestKey(chat, answer.callId);
  if (sending.has(held)) return { outcome: "answered" };
  sending.add(held);
  try {
    const stored = await storedSecret(chat, answer.callId);
    if (!stored) throw new ORPCError("NOT_FOUND", { message: "This chat holds no such request." });
    const ask = stored.args;
    const asked = askedAction(actions, ask);
    if ("problem" in asked) throw new ORPCError("BAD_REQUEST", { message: asked.problem });
    if (isAnswered(chat, answer.callId, stored)) return { outcome: "answered" };
    const names = ask.fields.map((field) => field.name);
    const given = Object.keys(answer.values);
    if (given.length !== names.length || given.some((name) => !names.includes(name)))
      throw new ORPCError("BAD_REQUEST", {
        message: "The values are not the fields this request asks for.",
      });
    const person = context.session.user;
    const values = Object.values(answer.values);
    const signal = AbortSignal.timeout(RUN_MS);
    let result: unknown;
    let refusal: string | null = null;
    try {
      result = await call(asked.procedure, merged(ask.input, answer.values), {
        context,
        signal,
        path: ask.action.split("."),
      });
      if (isAsyncIterable(result)) result = await drain(result, signal);
      // A procedure that reports a refusal in its result says so with `ok: false`.
      if (isJson(result) && result.ok === false)
        refusal =
          [result.message, result.reason].find(
            (each): each is string => typeof each === "string",
          ) ?? JSON.stringify(result);
    } catch (error) {
      if (!(error instanceof ORPCError)) throw error;
      if (error.code === "FORBIDDEN" && asked.action.access === "owner")
        return { outcome: "forbidden" };
      refusal = problemOf(error);
    }
    const labels = ask.fields.map((field) => field.label);
    const mark = (outcome: "done" | "refused") =>
      secretMark({ call: answer.callId, outcome, by: person.name, labels });
    const told = `${person.name} typed ${labels.join(", ")} on their own device; you do not see the value and never ask for it.`;
    if (refusal !== null) {
      const reason = scrubbed(refusal, values) || "it was not accepted";
      await chat.tell(
        `${mark("refused")}\n${told} ${ask.action} refused it: ${reason}\n` +
          `The card says only that it was not accepted and stays open: tell ${person.name}, in ` +
          "their language, what went wrong and what to type instead. Call request_secret again " +
          "only when the rest of the input has to change.",
      );
      return { outcome: "refused" };
    }
    settling.add(requestKey(chat, answer.callId, stored.at));
    const shown = scrubbed(JSON.stringify(clipped(await readable(result))), values);
    await chat.tell(
      `${mark("done")}\n${told} ${ask.action} ran with it, in ${person.name}'s name.\n` +
        `Result: ${shown}\nCarry on with what you needed it for.`,
    );
    return { outcome: "done" };
  } finally {
    sending.delete(held);
  }
}

const isScanAction = (name: string): name is ScanAction =>
  (SCAN_ACTIONS as readonly string[]).includes(name);

export const requestScanArgs = z.object({
  action: z.string().trim().min(1).max(100),
  /** The action's input: which Bot the link is for, and what the action asks besides. */
  input: z.record(z.string(), z.unknown()).default({}),
  reason: z.string().trim().min(1).max(300),
});
type ScanAsk = z.infer<typeof requestScanArgs>;

const scanTarget = z.object({ botId: z.string(), mode: whatsAppModeSchema.optional() });

/**
 * The action a scan request names and the Bot its link is for, or why a card cannot start it. Like
 * `askedAction`, it reads only the request and the catalog, so it answers the same every time.
 */
function askedScan(
  actions: ReadonlyMap<string, Entry>,
  ask: ScanAsk,
):
  | (Extract<Entry, { action: BotAction }> & {
      named: ScanAction;
      botId: string;
      mode: ScanRequestOpen["mode"];
    })
  | { problem: string } {
  if (!isScanAction(ask.action))
    return {
      problem: `${ask.action}: a card shows the code of ${SCAN_ACTIONS.join(" or ")} only.`,
    };
  const entry = actions.get(ask.action);
  if (!entry) return { problem: `No action named ${ask.action}.` };
  if (!("action" in entry)) return { problem: `${ask.action}: ${entry.refusal}` };
  const schema = entry.procedure["~orpc"].inputSchema;
  const read = schema instanceof z.ZodType ? schema.safeParse(ask.input) : null;
  if (!read) return { problem: `${ask.action}: a card cannot start it.` };
  if (!read.success) return { problem: `${ask.action}: ${misfitOf(read.error.issues)}` };
  const target = scanTarget.safeParse(read.data);
  if (!target.success) return { problem: `${ask.action}: a card cannot start it.` };
  return { ...entry, named: ask.action, botId: target.data.botId, mode: target.data.mode ?? null };
}

type ScanRequestOpen = Extract<ScanRequest, { state: "open" }>;

/**
 * A Bot's request for a code a person scans: checked, and answered at once. The card shows where
 * the call sits in the chat, and the Bot hears how the link ended in a turn `startScan` leads to.
 */
export function requestScan(
  caller: { person: Person | null },
  args: ScanAsk,
): Record<string, unknown> {
  const asked = askedScan(catalog(), args);
  if ("problem" in asked) throw new ToolRefusal(asked.problem);
  const { person } = caller;
  const who = !person
    ? "whoever opens this chat in Novogent (no person's message started this turn; in a card's or a routine's own run nobody sees the card, so name what you need in your summary instead)"
    : asked.action.access === "owner" && person.superadmin !== true
      ? `an owner of the installation (${person.name} is not one, so tell them an owner scans it in this chat)`
      : person.name;
  return {
    asked: true,
    message:
      `Asked. A card in this chat shows ${who} the code to scan with their phone and follows the ` +
      `link, and you are told here how ${args.action} went. End your turn with one sentence on ` +
      "what the card is for. Never put a code or a setup link in a message.",
  };
}

const storedScan = (chat: RequestChat, callId: string) =>
  storedCall(chat, callId, "request_scan", requestScanArgs, scanEndOf);

/** The Bot's link as this server reads it: by the app it links and the Bot it is for. */
export type ScanLook = (app: ScanEnd["app"], botId: string) => ScanLink | null;

/** How often a followed link is looked at. */
const FOLLOW_MS = 2_000;

// The links cards started that this process follows, by request, each by its latest start: a new
// code retires the follower of the one before. Hermes stores the turn that says how one ended only
// after the turn running there, so until then this process remembers the end.
const following = new Map<string, symbol>();
const endings = new Map<string, ScanEnd>();
const starting = new Set<string>();

const sameEnd = (a: ScanEnd, b: ScanEnd) =>
  JSON.stringify([a.outcome, a.app, a.account, a.username, a.failure]) ===
  JSON.stringify([b.outcome, b.app, b.account, b.username, b.failure]);

const endOf = ({ by: _by, ...end }: ScanMark): ScanEnd => end;

/** A request as its card shows it to `person`. */
export async function readScanRequest(
  chat: RequestChat,
  callId: string,
  person: Person,
  actions: ReadonlyMap<string, Entry> = catalog(),
): Promise<ScanRequest> {
  const stored = await storedScan(chat, callId);
  const asked = stored ? askedScan(actions, stored.args) : null;
  if (!stored || !asked || "problem" in asked) return { state: "missing" };
  const key = requestKey(chat, callId, stored.at);
  const told = stored.answer ? endOf(stored.answer) : null;
  const remembered = endings.get(key);
  if (remembered && told && sameEnd(remembered, told)) endings.delete(key);
  const busy = following.has(key);
  return {
    state: "open",
    action: asked.named,
    app: SCAN_APPS[asked.named],
    botId: asked.botId,
    mode: asked.mode,
    reason: stored.args.reason,
    allowed: asked.action.access !== "owner" || person.superadmin === true,
    following: busy,
    ended: busy ? null : (endings.get(key) ?? told),
  };
}

const APP_NAMES = { telegram: "Telegram", whatsapp: "WhatsApp" } as const;

/** What the Bot reads after the mark: how the link ended and what to do next. */
function toldOf(end: ScanEnd, by: string, botId: string): string {
  const app = APP_NAMES[end.app];
  if (end.outcome === "done") {
    const reached =
      end.app === "telegram"
        ? `${botId} is the Telegram bot @${end.username ?? "(name unknown)"}`
        : `WhatsApp is linked to ${botId}${end.account ? ` as ${[end.account.name, end.account.phone].filter(Boolean).join(", ")}` : ""}`;
    return `${by} scanned the code with their phone: ${reached}. Carry on with what you needed it for.`;
  }
  const next =
    "The card offers them a new code; tell them in one sentence, in their language, and call " +
    "request_scan again only when the input has to change.";
  return end.outcome === "expired"
    ? `The ${app} code expired before ${by} scanned it, or they left the card. ${next}`
    : `Linking ${app} failed (${end.failure ?? "unknown"}); the card shows ${by} why. ${next}`;
}

/** Remembers how a link ended and tells the Bot, in the name of the person who started it. */
async function tellEnd(
  chat: RequestChat,
  key: string,
  end: ScanEnd,
  by: string,
  botId: string,
): Promise<void> {
  endings.set(key, end);
  await chat.tell(`${scanMark({ ...end, by })}\n${toldOf(end, by, botId)}`);
}

const endedPhase = (phase: ScanLink["phase"]): phase is ScanEnd["outcome"] =>
  phase === "done" || phase === "expired" || phase === "failed";

/** Looks at a link until it ends, then tells the Bot. A link nobody watches any more ends expired. */
function follow(
  chat: RequestChat,
  key: string,
  run: symbol,
  request: { call: string; app: ScanEnd["app"]; botId: string; by: string },
  look: ScanLook,
  everyMs: number,
): void {
  const timer = setTimeout(() => {
    if (following.get(key) !== run) return;
    let link: ScanLink | null;
    try {
      link = look(request.app, request.botId);
    } catch {
      link = { phase: "failed", account: null, username: null, failure: "unknown" };
    }
    const phase = link?.phase ?? "expired";
    if (!endedPhase(phase)) {
      follow(chat, key, run, request, look, everyMs);
      return;
    }
    following.delete(key);
    const end: ScanEnd = {
      call: request.call,
      app: request.app,
      outcome: phase,
      account: link?.account ?? null,
      username: link?.username ?? null,
      failure: link?.failure ?? null,
    };
    // No caller waits on a follower; the card still shows the end this process remembers.
    tellEnd(chat, key, end, request.by, request.botId).catch(() =>
      // @allow-console
      console.error(`Telling ${request.botId} how a scan card's link ended failed`),
    );
  }, everyMs);
  timer.unref?.();
}

/**
 * Starts the link a scan request names, as the person who pressed the card's button: the action's
 * own builder decides whether they may. The call and its input come from the chat's stored rows,
 * never from the client. This server then follows the link and tells the Bot how it ended, in a
 * turn written in the person's name; the code itself reaches only screens that read it live.
 */
export async function startScan(
  context: SignedInContext,
  chat: RequestChat,
  callId: string,
  look: ScanLook,
  actions: ReadonlyMap<string, Entry> = catalog(),
  everyMs = FOLLOW_MS,
): Promise<ScanStart> {
  const held = requestKey(chat, callId);
  if (starting.has(held)) return { outcome: "started" };
  starting.add(held);
  try {
    const stored = await storedScan(chat, callId);
    if (!stored) throw new ORPCError("NOT_FOUND", { message: "This chat holds no such request." });
    const asked = askedScan(actions, stored.args);
    if ("problem" in asked) throw new ORPCError("BAD_REQUEST", { message: asked.problem });
    const key = requestKey(chat, callId, stored.at);
    const app = SCAN_APPS[asked.named];
    // A second press while the link still runs changes nothing; one after it ended starts anew.
    const running = following.has(key) ? look(app, asked.botId) : null;
    if (running && !endedPhase(running.phase)) return { outcome: "started" };
    let failure: ScanEnd["failure"] = null;
    try {
      const result = await call(asked.procedure, stored.args.input, {
        context,
        signal: AbortSignal.timeout(RUN_MS),
        path: asked.named.split("."),
      });
      // A link that could not start says so with `ok: false` and its reason.
      if (isJson(result) && result.ok === false)
        failure = scanFailureSchema.catch("unknown").parse(result.reason);
    } catch (error) {
      if (!(error instanceof ORPCError)) throw error;
      if (error.code === "FORBIDDEN" && asked.action.access === "owner")
        return { outcome: "forbidden" };
      failure = "unknown";
    }
    endings.delete(key);
    following.delete(key);
    const by = context.session.user.name;
    if (failure) {
      const end = { call: callId, app, outcome: "failed" as const, failure };
      await tellEnd(chat, key, { ...end, account: null, username: null }, by, asked.botId);
      return { outcome: "ended" };
    }
    const run = Symbol(key);
    following.set(key, run);
    follow(chat, key, run, { call: callId, app, botId: asked.botId, by }, look, everyMs);
    return { outcome: "started" };
  } finally {
    starting.delete(held);
  }
}
