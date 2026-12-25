import { createHash, randomUUID } from "node:crypto";
import { botIdSchema } from "./schemas/bots";
import {
  BotConnection,
  storedToolCall,
  type TranscriptPage,
  type TranscriptRow,
} from "@novogent/hermes";
import {
  call,
  DecoratedProcedure,
  isProcedure,
  isStartWithMiddlewares,
  ORPCError,
  ValidationError,
  type AnyMiddleware,
  type AnyProcedure,
  type AnyRouter,
} from "@orpc/server";
import { z } from "zod";

import { ACTION_LINES, READ_FIRST } from "./bot-action-lines";
import { actionSearch } from "./bot-action-search";
import { scanMark, secretMark, type ScanMark, type SecretMark } from "./company/decision-mark";
import { ToolRefusal } from "./company/desk";
import { shownName } from "./company/organization";
import {
  actionNameSchema,
  checkOwnerAction,
  isOwnersOnly,
  standingOwners,
} from "./company/owner-action";
import { standingAccess } from "./company/standing-permissions";
import { quoted } from "./company/turn";
import { accessOf as callerAccess, currentPerson, type Access } from "./access/access";
import { FROM_AWAY, NOBODY_ASKED } from "./access/enforce";
import { UNASKED_READS } from "./access/unasked";
import type { BotCaller, Context, Person, ServerContext } from "./context";
import {
  personProcedure,
  signedInOwnerProcedure,
  signedInProcedure,
  superadminProcedure,
} from "./index";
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
import type { OfferAnswer } from "./schemas/settings-offers";
import { OWN_KEY_MARK, SECRET_MARK, secretRefusal, SOME_SECRETS } from "./schemas/secret";
import {
  SECRET_FIELDS_MAX,
  secretActionSchema,
  secretAskedFieldSchema,
  secretFieldSchema,
  type SecretAction,
  type SecretOutcome,
  type SecretRequest,
} from "./schemas/secret-requests";

// A Bot reads and changes Novogent through the same procedures people call from the apps: the plugin
// finds them by words (`find_novogent_action`) and runs one by name (`run_novogent_action`). A value
// only a person gives (a field its schema marks secret) never comes from a Bot's input: the Bot
// asks for it with `request_secret`, and the person's own device sends it with their sign-in. A key
// the Bot made itself with code comes from a file, beside the input, for the fields that allow it. A
// code only a person's phone scans is the same: the Bot asks with `request_scan`, and the person's
// own device starts the link and shows the code.

/** What a Bot needs to run an action: who must have asked for it. */
export type ActionAccess = "anyone" | "person" | "owner";

/** One action a Bot can find: the procedure's dotted name, what it does and its input. */
export interface BotAction {
  name: string;
  does: string;
  access: ActionAccess;
  /** The guide's reference to read before running it; absent when its input says enough. */
  read?: string;
  /** The input as JSON Schema; null for an action that takes none. */
  input: unknown;
  /**
   * The input's secret fields by dotted path, which a Bot never fills; `values.*` for a record whose
   * procedure says per key which values are secrets. Absent for an action with none.
   */
  secrets?: string[];
  /** The ones among `secrets` a Bot may fill with a value it made itself, from a file. */
  ownKeys?: string[];
}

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
  | { name: string; does: string; refusal: string };

/** Who must ask for a procedure, from the builder it starts with; a public one is anyone's. */
const accessOf = (procedure: AnyProcedure): ActionAccess | "signed-in" => {
  const has = (builder: { "~orpc": { middlewares: readonly AnyMiddleware[] } }) =>
    isStartWithMiddlewares(procedure["~orpc"].middlewares, builder["~orpc"].middlewares);
  if (has(signedInProcedure) || has(signedInOwnerProcedure)) return "signed-in";
  if (has(superadminProcedure)) return "owner";
  return has(personProcedure) ? "person" : "anyone";
};

const areas: Readonly<Record<string, { about: string; actions: unknown }>> = ACTION_LINES;

/** The line of the procedure at `path`; empty for a router that is not the app's. */
function lineOf([area = "", ...rest]: readonly string[]): string {
  const line = rest.reduce<unknown>(
    (at, key) => (isJson(at) ? at[key] : undefined),
    areas[area]?.actions,
  );
  return typeof line === "string" ? line : "";
}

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
  /** Those a Bot may hand over itself, as the catalog writes them (`values.*` for a record). */
  own: string[];
}

function secretFields(schema: unknown): SecretFields {
  const fixed = new Set<string>();
  const open = new Set<string>();
  const own = new Set<string>();
  const walk = (inner: unknown, path: string[], depth: number) => {
    const node = nodeOf(inner, schema);
    if (!node || depth > SCHEMA_DEPTH) return;
    if (node[OWN_KEY_MARK] === true)
      own.add([...path, ...(node[SECRET_MARK] === SOME_SECRETS ? ["*"] : [])].join("."));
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
  return {
    fixed: [...fixed].filter(Boolean),
    open: [...open].filter(Boolean),
    own: [...own].filter(Boolean),
  };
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
      const does = lineOf(path);
      const access = accessOf(inner);
      if (NOT_FOR_BOTS[name]) found.set(name, { name, does, refusal: NOT_FOR_BOTS[name] });
      else if (access === "signed-in") found.set(name, { name, does, refusal: SIGNED_IN_ONLY });
      else {
        try {
          const input = inputOf(inner);
          const { fixed, open, own } = secretFields(input);
          const secrets = [...fixed, ...open.map((path) => `${path}.*`)];
          const read = READ_FIRST[name];
          const action = {
            name,
            does,
            access,
            ...(read ? { read } : {}),
            input,
            ...(secrets.length ? { secrets } : {}),
            ...(own.length ? { ownKeys: own } : {}),
          };
          found.set(name, { action, procedure: inner, hides: outputSecretsOf(inner) });
        } catch {
          found.set(name, { name, does, refusal: TAKES_A_FILE });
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

let search: ((words: string) => string[]) | null = null;

/** The names of the actions `words` ask for, the best match first. */
function matching(words: string): string[] {
  search ??= actionSearch(
    [...catalog()].map(([name, entry]) => {
      const { does, input } = "action" in entry ? entry.action : { does: entry.does, input: null };
      return { name, does, area: areas[name.split(".")[0] ?? ""]?.about ?? "", input };
    }),
  );
  return search(words);
}

export const findActionArgs = z.object({
  words: z.string().trim().max(200).default(""),
});

/**
 * The actions that match `words` best, with their inputs; without words, every area with the names
 * of its actions. Actions a Bot cannot run are named with the reason.
 */
export function findActions(
  args: z.infer<typeof findActionArgs>,
  /** Why the turn cannot run an action; null for one it can. */
  barred: (action: BotAction) => string | null,
): Record<string, unknown> {
  if (!args.words) {
    const listed: Record<string, { about: string; actions: string[] }> = {};
    for (const [name, entry] of catalog()) {
      if (!("action" in entry) || barred(entry.action)) continue;
      const area = name.split(".")[0] ?? "";
      listed[area] ??= { about: areas[area]?.about ?? "", actions: [] };
      listed[area].actions.push(name);
    }
    return {
      areas: listed,
      message: "Call again with words from the area or action you need to see its input.",
    };
  }
  const found = matching(args.words).flatMap((name) => catalog().get(name) ?? []);
  const open = found.flatMap((entry) =>
    "action" in entry && !barred(entry.action) ? [entry.action] : [],
  );
  const actions = found.map((entry) => {
    const { name, does } = "action" in entry ? entry.action : entry;
    const unavailable = "action" in entry ? barred(entry.action) : entry.refusal;
    return "action" in entry && !unavailable ? entry.action : { name, does, unavailable };
  });
  if (actions.length === 0)
    return {
      actions,
      message:
        "Nothing matches; call with no words to see every area. This searches Novogent's actions, not " +
        "the services it can work with: for a service or an app somebody named, read " +
        "references/connect.md of your guide before you say that there is no way.",
    };
  // A request that names only an area, such as "group chat", matches all of it alike.
  const shown = new Set(found.map((entry) => ("action" in entry ? entry.action.name : entry.name)));
  const area = [...shown][0]?.split(".")[0] ?? "";
  const also = [...catalog()].flatMap(([name, entry]) =>
    name.startsWith(`${area}.`) && "action" in entry && !barred(entry.action) && !shown.has(name)
      ? [name]
      : [],
  );
  const some = (has: (action: BotAction) => boolean) => open.some(has);
  return {
    actions,
    ...(also.length > 0 ? { also } : {}),
    message: [
      "Run one with run_novogent_action and an input that follows its schema.",
      ...(also.length > 0
        ? ["`also` names the area's other actions: search a name to see its input."]
        : []),
      ...(some((action) => action.read !== undefined)
        ? [
            "An action with `read` needs that file of your guide first: open it with skill_view " +
              "(name novogent:guide, file_path the path), unless this conversation still holds its text.",
          ]
        : []),
      ...(some((action) => action.access !== "anyone")
        ? [
            "`access` says whose message must have started this turn: `owner` an owner's, `person` " +
              "a person's, for their own setting or a loss nobody can undo. One listed here without " +
              "`unavailable` is open to this turn, also where an owner allowed you it from now on.",
          ]
        : []),
      ...(actions.some((action) => "unavailable" in action)
        ? ["An action with `unavailable` cannot run in this turn, by any name; its text says why."]
        : []),
      ...(some((action) => action.secrets !== undefined)
        ? [
            "A field listed under `secrets` is never yours to fill and never asked for in chat: call " +
              "request_secret and the person types it on a card.",
          ]
        : []),
    ].join(" "),
  };
}

const OWNERS_ONLY =
  "Only an owner of the installation changes this, while their own message asks you to. In any other turn, bring it to the owners once with escalate, for_owner true, and this action and its input. An owner can also allow you the action from now on.";
const A_PERSONS =
  "It belongs to a person, or removes what nobody can bring back: only a person's own message in this turn starts it.";
const NO_RIGHT = "The person this turn acts for has no access that covers this on any Bot.";

/**
 * The owner's actions this turn runs without an owner in it, each with the owner who allowed the Bot
 * that action from now on. None in an owner's own turn, which needs no permission, in one nobody
 * asked for, or on another computer.
 */
async function allowedFromNowOn(
  server: ServerContext,
  caller: BotCaller,
): Promise<ReadonlyMap<string, string>> {
  const access = await standingAccess(server, caller);
  return !access || access.owner || access.away
    ? new Map()
    : standingOwners(server, caller.profile);
}

/**
 * The owner as whom the call runs, when one allowed the Bot this action from now on; null when it
 * runs with the turn's own rights. The input still has to be one an owner could have allowed.
 */
async function ownerBehind(
  server: ServerContext,
  caller: BotCaller,
  { action: name, input = {} }: z.infer<typeof runActionArgs>,
): Promise<Person | null> {
  const ownerId = (await allowedFromNowOn(server, caller)).get(name);
  if (!ownerId || !isJson(input)) return null;
  await checkOwnerAction(server, caller.profile, { name, input });
  return currentPerson(server, ownerId);
}

/** The actions of `findActions` for the turn `caller` stands for, by the rule that runs them. */
export async function discoverActions(
  server: ServerContext,
  caller: BotCaller,
  args: z.infer<typeof findActionArgs>,
): Promise<Record<string, unknown>> {
  // The policies are read from the finished router, which this module is part of.
  const { policyNamed } = await import("./access/registry");
  const access = await callerAccess({ ...server, session: null, bot: caller }).catch(
    (error: unknown) => {
      if (error instanceof ORPCError) throw new ToolRefusal(problemOf(error));
      throw error;
    },
  );
  const allowed = await allowedFromNowOn(server, caller);
  return findActions(args, ({ name, access: asks }) => {
    const policy = policyNamed(name);
    if (!access || !policy) return NO_RIGHT;
    const lacks =
      policy.rule === "permitted"
        ? !access.allows(policy.permission)
        : (asks === "owner" || policy.rule === "owner") && !access.owner;
    if (lacks) {
      if (allowed.has(name)) return null;
      return access.away ? FROM_AWAY : OWNERS_ONLY;
    }
    if (asks === "person" && !access.person) return A_PERSONS;
    // Whether the turn runs in that group is checked against the input, when the action runs.
    if (access.unasked && policy.rule !== "seat" && !UNASKED_READS.has(name)) return NOBODY_ASKED;
    const need =
      policy.rule === "bot"
        ? policy.need
        : ["chat", "screen"].includes(policy.rule)
          ? "message"
          : undefined;
    return need && access.bots(need).size === 0 ? NO_RIGHT : null;
  });
}

export const runActionArgs = z.object({
  action: actionNameSchema,
  input: z.unknown().optional(),
  /** Values the Bot made itself, by the field each fills; the plugin read them from files. */
  secrets: z
    .record(secretFieldSchema, z.string().min(1).max(8192))
    .refine((values) => Object.keys(values).length <= SECRET_FIELDS_MAX)
    .optional(),
});

/** Whether a Bot may fill `field` with a value it made itself, named alone or as one of a record. */
const takesOwn = ({ ownKeys = [] }: BotAction, field: string): boolean =>
  ownKeys.includes(field) || ownKeys.includes(`${field.slice(0, field.lastIndexOf("."))}.*`);

/** Why values a Bot handed over do not go into `action`; null when they may. */
function handedProblem(
  action: BotAction,
  person: Person | null,
  fields: readonly string[],
): string | null {
  if (fields.length === 0) return null;
  if (!person)
    return `${action.name}: a key you made is saved only while the person who asked for it is in this turn.`;
  const not = fields.filter((field) => !takesOwn(action, field));
  return not.length > 0 ? `${action.name}: ${secretRefusal(not)}` : null;
}

/**
 * Runs one action as the calling Bot, with the rights of the person whose message started its turn,
 * of the one its routine or card runs for, or of nobody; its changes are recorded under the Bot. An
 * owner's action the Bot was allowed from now on runs as the owner who allowed it. A refusal names
 * what to change.
 */
export async function runAction(
  server: ServerContext,
  caller: BotCaller,
  args: z.infer<typeof runActionArgs>,
  lifetime?: AbortSignal,
): Promise<Record<string, unknown>> {
  const entry = catalog().get(args.action);
  if (!entry)
    throw new ToolRefusal(
      `No action named ${args.action}. Find it with find_novogent_action first.`,
    );
  if (!("action" in entry)) throw new ToolRefusal(`${args.action}: ${entry.refusal}`);
  const secrets = filledSecrets(entry.action.input, args.input);
  if (secrets.length > 0) {
    const own = secrets.every((field) => takesOwn(entry.action, field));
    throw new ToolRefusal(
      `${args.action}: ${secretRefusal(secrets)}` +
        (own ? " One you made yourself with code goes in key_files, from a file." : ""),
    );
  }
  const given = args.secrets ?? {};
  const handed = Object.keys(given);
  const problem = handedProblem(entry.action, caller.person, handed);
  if (problem) throw new ToolRefusal(problem);
  const values = Object.values(given);
  // A link whose code nobody sees would only wait for a scan that never comes.
  if (isScanAction(args.action))
    throw new ToolRefusal(
      `${args.action} shows a code a person scans with their phone. Call request_scan with this ` +
        "action and its input: a card in the chat shows the code and you are told how it went.",
    );
  const { person } = caller;
  const ownersOnly = await isOwnersOnly(entry.action);
  const owner = ownersOnly ? await ownerBehind(server, caller, args) : null;
  const bot = owner ? { profile: caller.profile, person: owner } : caller;
  const context: Context = { ...server, session: null, bot: { ...bot, handed } };
  const input =
    handed.length > 0 ? merged(isJson(args.input) ? args.input : {}, given) : args.input;
  lifetime?.throwIfAborted();
  const deadline = AbortSignal.timeout(RUN_MS);
  const signal = lifetime ? AbortSignal.any([lifetime, deadline]) : deadline;
  let result: unknown;
  try {
    result = await call(entry.procedure, input ?? (entry.action.input ? {} : undefined), {
      context,
      signal,
      path: args.action.split("."),
    });
    if (isAsyncIterable(result)) result = await drain(result, signal);
  } catch (error) {
    // An owner stands behind a call allowed from now on, so its refusal is never for want of one.
    const asks = ownersOnly && !owner ? "owner" : "anyone";
    throw new ToolRefusal(scrubbed(refusalOf(args.action, asks, owner ?? person, error), values));
  }
  const shown = entry.hides.reduce((at, path) => hiddenAt(at, path.split(".")), result);
  const answer = clipped(await readable(shown));
  return {
    result: values.length > 0 ? JSON.parse(scrubbed(JSON.stringify(answer), values)) : answer,
    as: owner
      ? `allowed from now on by ${shownName(owner.name)}`
      : person
        ? `asked by ${shownName(person.name)}`
        : caller.work
          ? "for the person this work belongs to, who is not in this turn"
          : "no person asked",
  };
}

// An app's page (ADR-028) runs on somebody's screen while somebody else wrote it, so it runs a listed
// few of the actions a Bot runs. An action nobody added here is refused, a new one included.
/** The actions on an app's own records and files, which its page runs with no line in its manifest. */
export const isPageData = (name: string) =>
  name.startsWith("apps.records.") || name === "apps.files.list" || name === "apps.files.remove";

/**
 * What a page reads of the company. Each answers by the Bots in `context.access` alone: nothing kept
 * for one person, and no write, because a write in the viewer's name steers Bots, rules or decisions.
 */
const PAGE_READS: ReadonlySet<string> = new Set([
  "board.card",
  "board.list",
  "bots.list",
  "budget.state",
  "budget.usage",
  "company.appearance",
  "goals.state",
  "hub.board",
  "organization.chart",
  "reports.report",
  "reports.scorecard",
  "reports.state",
  "routines.all",
]);

const pageMay = (name: string) => PAGE_READS.has(name) || isPageData(name);

/** The names of every action an app's page may run, which an app's manifest picks from. */
export function pageActionNames(): string[] {
  return [...catalog()].flatMap(([name, entry]) =>
    "action" in entry && pageMay(name) ? [name] : [],
  );
}

/**
 * Runs action `name` for an app's page: `context` is the viewer's own, and the action answers with
 * `access`, which may be narrower. Refused with `FORBIDDEN` when a page may not run it or `input`
 * fills a secret, and with the output's secrets hidden.
 */
export async function runPageAction(
  context: Context,
  name: string,
  input: unknown,
  access: Access,
): Promise<unknown> {
  const entry = catalog().get(name);
  const refuse = (message: string) => new ORPCError("FORBIDDEN", { message });
  if (!entry) throw refuse(`No action named ${name}.`);
  if (!("action" in entry)) throw refuse(`${name}: ${entry.refusal}`);
  if (!pageMay(name))
    throw refuse(`${name}: an app does not do this; a person does it in Novogent itself.`);
  const secrets = filledSecrets(entry.action.input, input);
  if (secrets.length > 0) throw refuse(`${name}: ${secretRefusal(secrets)}`);
  const signal = AbortSignal.timeout(RUN_MS);
  // After the procedure's own checks of the viewer, its handler reads with the page's rights.
  const narrowed = new DecoratedProcedure(entry.procedure["~orpc"]).use(({ next }) =>
    next({ context: { access } }),
  );
  let result = await call(narrowed, input ?? (entry.action.input ? {} : undefined), {
    context,
    signal,
    path: name.split("."),
  });
  if (isAsyncIterable(result)) result = await drain(result, signal);
  return readable(entry.hides.reduce((at, path) => hiddenAt(at, path.split(".")), result));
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
    if (error.message === FROM_AWAY) return `${name}: ${FROM_AWAY}`;
    if (error.code === "FORBIDDEN" && access === "owner") {
      if (!person)
        return `${name}: only an owner of the installation changes this, while their own message in your Bot Chat or a topic asks you to.`;
      const who = shownName(person.name);
      return `${name}: only an owner of the installation changes this, and ${who} is not an owner. Ask the owners with the escalate tool and for_owner true: give this action as \`action\` and its input as \`input\`, say in the title what it does and for whom, and tell ${who} you asked. When an owner allows it, Novogent runs it once; do not run it yourself. An owner can also allow you the action from now on, and the answer says so; then you run it yourself.`;
    }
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
  action: actionNameSchema,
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

/** Stands in for a value nobody typed yet, long enough for a key or a password. */
const UNTYPED = "not-typed-yet-0000";

/**
 * The asked fields the action drops with the rest of this input: another branch of a union takes
 * them. An input that does not fit is not judged here; the person's answer tells what is wrong.
 */
function droppedFields(procedure: AnyProcedure, ask: SecretAsk): string[] {
  const schema = procedure["~orpc"].inputSchema;
  if (!(schema instanceof z.ZodType)) return [];
  const names = ask.fields.map((field) => field.name);
  const read = schema.safeParse(
    merged(ask.input, Object.fromEntries(names.map((name) => [name, UNTYPED]))),
  );
  if (read.success) return names.filter((name) => valueAt(read.data, name) === undefined);
  const unknown = new Set(
    read.error.issues.flatMap((issue) =>
      issue.code === "unrecognized_keys"
        ? issue.keys.map((key) => [...issue.path, key].join("."))
        : [],
    ),
  );
  return names.filter((name) => unknown.has(name));
}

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
  // Without a host to name, the card would keep from the person where their value goes.
  const { unread } = addressesIn(entry.action.input, ask.input);
  if (unread.length > 0)
    return {
      problem: `${ask.action}: no host can be read from ${unread.join(", ")}. Give the address as https://host/path.`,
    };
  const dropped = droppedFields(entry.procedure, ask);
  if (dropped.length > 0)
    return {
      problem: `${ask.action}: with this input the action does not take ${dropped.join(", ")}, so the card would ask for nothing it uses.`,
    };
  // The card names the action in the app's own words, and has a line for the listed ones only.
  const named = secretActionSchema.safeParse(ask.action);
  if (!named.success) return { problem: `${ask.action}: a card cannot ask for its secrets.` };
  return { ...entry, named: named.data };
}

/** Field names that hold an address even when the value names no scheme. */
const ADDRESS_KEY = /(url|uri|address|endpoint|host|hostname|origin|site)$/i;
const WEB_SCHEMES = new Set(["http:", "https:", "ws:", "wss:"]);

/**
 * The host an address names; null for any other text. A bare host counts only under an address's
 * name. An address goes through the parser the action's own request uses, which drops a tab or a
 * line break and takes a space in the path.
 */
function hostOf(value: string, addressed: boolean): string | null {
  const text = value.trim();
  const whole = URL.parse(text);
  if (whole && WEB_SCHEMES.has(whole.protocol)) return whole.host || null;
  if (!addressed || !text || /\s/.test(text) || text.includes("://")) return null;
  return URL.parse(`https://${text}`)?.host || null;
}

/**
 * The hosts of the addresses a request's input carries: where the action sends what the person
 * types. The server reads them from the call, so a card names the place whatever the Bot wrote as
 * its reason. Only fields the action's input declares count: the action drops any other, so a host
 * named there would only mislead. `unread` names the address fields no host could be read from.
 */
function addressesIn(schema: unknown, input: unknown): { hosts: string[]; unread: string[] } {
  const found = new Set<string>();
  const unread = new Set<string>();
  const walk = (inner: unknown, at: unknown, key: string, depth: number) => {
    const node = nodeOf(inner, schema);
    if (!node || depth > SCHEMA_DEPTH) return;
    if (typeof at === "string") {
      const addressed = ADDRESS_KEY.test(key);
      const host = hostOf(at, addressed);
      if (host) found.add(host);
      else if (addressed && at !== "") unread.add(key);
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
  return { hosts: [...found], unread: [...unread] };
}

/** The hosts a card names: those of the request, without the installation's own (`own`, its origins). */
function hostsOf(schema: unknown, input: unknown, own: readonly string[]): string[] {
  const ours = new Set(own.map((origin) => URL.parse(origin)?.host));
  return addressesIn(schema, input).hosts.filter((host) => !ours.has(host));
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
      ? `an owner of the installation (${shownName(person.name)} is not one, so tell them an owner types it in this chat)`
      : shownName(person.name);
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
  db: ServerContext["db"];
  /** What tells this chat from every other in the company. */
  key: string;
  /** A replacement socket must issue its own card before it can accept values. */
  connection?: string;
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
export type SignedInContext = Context & { session: NonNullable<Context["session"]> };

/** How far back a request's call is looked for: pages of the chat's newest rows. */
const REQUEST_PAGES = 5;

/** A Bot's request as a chat's stored rows hold it: the call's arguments and its last answer. */
interface StoredCall<A, E> {
  args: A;
  row: number | null;
  /** When the call was made, which tells it from an earlier call a provider gave the same id. */
  at: number | null;
  /** The last answer to it, from the turn that told the Bot; null while none was given. */
  answer: E | null;
}

/**
 * The call of `tool` a call id names in a chat's stored rows, read with `args`, and the newest
 * answer `answerOf` finds for it; null when the chat holds no such call.
 */
export async function storedCall<A, E extends { call: string }>(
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
      return read.success
        ? { args: read.data, row: row.row_id ?? null, at: row.timestamp ?? null, answer }
        : null;
    }
    if (!got.nextCursor) break;
    cursor = got.nextCursor;
  }
  return null;
}

type StoredSecret = StoredCall<SecretAsk, SecretMark>;

const storedSecret = (chat: RequestChat, callId: string) =>
  storedCall(chat, callId, "request_secret", requestSecretArgs, secretAnswerOf);

// Hermes stores the answer only after the current turn. Keep accepted answers and scan outcomes
// until the chat records them, and prevent concurrent submissions of the same request.
function newRequestState() {
  return {
    settling: new Set<string>(),
    sending: new Set<string>(),
    revisions: new Map<string, string>(),
    starting: new Set<string>(),
    following: new Map<string, () => ReturnType<ScanLook>>(),
    endings: new Map<string, ScanEnd>(),
    offers: new Map<string, OfferAnswer["outcome"]>(),
  };
}

const requests = new WeakMap<RequestChat["db"], ReturnType<typeof newRequestState>>();

export function requestState({ db }: RequestChat, context?: SignedInContext) {
  if (context && context.db !== db) throw new ORPCError("FORBIDDEN");
  let state = requests.get(db);
  if (!state) {
    state = newRequestState();
    requests.set(db, state);
  }
  return state;
}

export const requestKey = (
  chat: RequestChat,
  callId: string,
  stored?: StoredCall<unknown, unknown>,
) =>
  createHash("sha256")
    .update(JSON.stringify([chat.key, callId, stored?.row, stored?.at, stored?.args]))
    .digest("hex");

// Providers can reuse a tool call ID. Never apply values from an older card to a different
// action, target or chat. Eviction or a server restart requires reading the card again.
function viewerKey(
  chat: RequestChat,
  callId: string,
  stored: StoredCall<unknown, unknown>,
  person: Person,
) {
  return JSON.stringify([requestKey(chat, callId, stored), chat.connection, person.id]);
}

export function cardRevision(
  chat: RequestChat,
  callId: string,
  stored: StoredCall<unknown, unknown>,
  person: Person,
) {
  const { revisions } = requestState(chat);
  const key = viewerKey(chat, callId, stored, person);
  const current = revisions.get(key);
  if (current) return current;
  const revision = randomUUID();
  revisions.set(key, revision);
  if (revisions.size > 4096) {
    const oldest = revisions.keys().next();
    if (!oldest.done) revisions.delete(oldest.value);
  }
  return revision;
}

export function consumeRevision(
  chat: RequestChat,
  callId: string,
  stored: StoredCall<unknown, unknown>,
  person: Person,
  expected: string,
) {
  const { revisions } = requestState(chat);
  const key = viewerKey(chat, callId, stored, person);
  if (!expected || revisions.get(key) !== expected)
    throw new ORPCError("CONFLICT", { message: "Read the current request before answering it." });
  revisions.delete(key);
}

/** Whether the action took an answer to `stored` already. */
function isAnswered(chat: RequestChat, callId: string, stored: StoredSecret): boolean {
  const { settling } = requestState(chat);
  const key = requestKey(chat, callId, stored);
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
    revision: cardRevision(chat, callId, stored, person),
    action: asked.named,
    hosts: hostsOf(asked.action.input, ask.input, chat.origins),
    reason: ask.reason,
    fields: ask.fields,
    allowed: asked.action.access !== "owner" || person.superadmin === true,
    refused: stored.answer?.outcome === "refused",
  };
}

/**
 * `text` with every value a person typed cut out of it, also as JSON writes one with a quote or a
 * backslash, so no reply or turn repeats one.
 */
function scrubbed(text: string, values: readonly string[]): string {
  const plain = values.flatMap((value) => [value, value.trim()]);
  const cuts = [...new Set([...plain, ...plain.map((value) => JSON.stringify(value).slice(1, -1))])]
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
  answer: { callId: string; revision: string; values: Readonly<Record<string, string>> },
  actions: ReadonlyMap<string, Entry> = catalog(),
): Promise<SecretOutcome> {
  const { sending, settling } = requestState(chat, context);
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
    consumeRevision(chat, answer.callId, stored, person, answer.revision);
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
    const who = shownName(person.name);
    const by = BotConnection.words.name(person.name);
    const mark = (outcome: "done" | "refused") =>
      secretMark({ call: answer.callId, outcome, by, labels });
    const told = `${who} typed ${labels.map((label) => shownName(label)).join(", ")} on their own device; you do not see the value and never ask for it.`;
    if (refusal !== null) {
      const reason = scrubbed(refusal, values) || "it was not accepted";
      await chat.tell(
        `${mark("refused")}\n${told} ${ask.action} refused it: ${quoted(reason)}\n` +
          `The card says only that it was not accepted and stays open: tell ${who}, in ` +
          "their language, what went wrong and what to type instead. Call request_secret again " +
          "only when the rest of the input has to change.",
      );
      return { outcome: "refused" };
    }
    settling.add(requestKey(chat, answer.callId, stored));
    // JSON holds every string of the result on this one line, but for the separators it leaves raw.
    const shown = scrubbed(JSON.stringify(clipped(await readable(result))), values).replace(
      /[\u0085\u2028\u2029]/g,
      " ",
    );
    await chat.tell(
      `${mark("done")}\n${told} ${ask.action} ran with it, in ${who}'s name.\n` +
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
  action: actionNameSchema,
  /** The action's input: which Bot the link is for, and what the action asks besides. */
  input: z.record(z.string(), z.unknown()).default({}),
  reason: z.string().trim().min(1).max(300),
});
type ScanAsk = z.infer<typeof requestScanArgs>;

const scanTarget = z.object({ botId: botIdSchema, mode: whatsAppModeSchema.optional() });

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
      ? `an owner of the installation (${shownName(person.name)} is not one, so tell them an owner scans it in this chat)`
      : shownName(person.name);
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
export type ScanLook = (
  app: ScanEnd["app"],
  botId: string,
) => ScanLink | null | Promise<ScanLink | null>;

/** How often a followed link is looked at. */
const FOLLOW_MS = 2_000;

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
  const { endings, following } = requestState(chat);
  const key = requestKey(chat, callId, stored);
  const told = stored.answer ? endOf(stored.answer) : null;
  const remembered = endings.get(key);
  if (remembered && told && sameEnd(remembered, told)) endings.delete(key);
  const busy = following.has(key);
  return {
    state: "open",
    revision: cardRevision(chat, callId, stored, person),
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
        : `WhatsApp is linked to ${botId}${end.account ? ` as ${[end.account.name && shownName(end.account.name), end.account.phone].filter(Boolean).join(", ")}` : ""}`;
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
  requestState(chat).endings.set(key, end);
  const { name } = BotConnection.words;
  const account = end.account && {
    ...end.account,
    name: end.account.name && name(end.account.name),
  };
  const mark = scanMark({ ...end, account, by: name(by) });
  await chat.tell(`${mark}\n${toldOf(end, shownName(by), botId)}`);
}

const endedPhase = (phase: ScanLink["phase"]): phase is ScanEnd["outcome"] =>
  phase === "done" || phase === "expired" || phase === "failed";

/** Looks at a link until it ends, then tells the Bot. A link nobody watches any more ends expired. */
function follow(
  chat: RequestChat,
  key: string,
  run: () => ReturnType<ScanLook>,
  request: { call: string; app: ScanEnd["app"]; botId: string; by: string },
  everyMs: number,
): void {
  const { following } = requestState(chat);
  const timer = setTimeout(async () => {
    if (following.get(key) !== run) return;
    let link: ScanLink | null;
    try {
      link = await run();
    } catch {
      link = { phase: "failed", account: null, username: null, failure: "unknown" };
    }
    if (following.get(key) !== run) return;
    const phase = link?.phase ?? "expired";
    if (!endedPhase(phase)) {
      follow(chat, key, run, request, everyMs);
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
  { callId, revision }: { callId: string; revision: string },
  resolveLook: (botId: string) => Promise<ScanLook>,
  actions: ReadonlyMap<string, Entry> = catalog(),
  everyMs = FOLLOW_MS,
): Promise<ScanStart> {
  const { starting, following, endings } = requestState(chat, context);
  const held = requestKey(chat, callId);
  if (starting.has(held)) return { outcome: "started" };
  starting.add(held);
  try {
    const stored = await storedScan(chat, callId);
    if (!stored) throw new ORPCError("NOT_FOUND", { message: "This chat holds no such request." });
    const asked = askedScan(actions, stored.args);
    if ("problem" in asked) throw new ORPCError("BAD_REQUEST", { message: asked.problem });
    const key = requestKey(chat, callId, stored);
    const app = SCAN_APPS[asked.named];
    consumeRevision(chat, callId, stored, context.session.user, revision);
    // A second press while the link still runs changes nothing; one after it ended starts anew.
    const running = await following.get(key)?.();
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
    // A card may link another Bot. Only the requesting chat receives the outcome.
    const look = await resolveLook(asked.botId);
    const run = () => look(app, asked.botId);
    following.set(key, run);
    follow(chat, key, run, { call: callId, app, botId: asked.botId, by }, everyMs);
    return { outcome: "started" };
  } finally {
    starting.delete(held);
  }
}
