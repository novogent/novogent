import { runTeammateAction } from "./ability-dispatch";
import { nativeCard, workerCardId } from "./company-board";
import { checkNote, endCard, endCardArgs } from "./card-checks";
import { cardSendsNote, routineSendsNote, type SendWork } from "./earlier-sends";
import { requireApart } from "./apart";
import { currentAuthority, publicationPending } from "./delivery";
import { isAsked, submissionAt, tieTurn, turnPerson, type TurnMoment } from "./turn";
import {
  chatStands,
  deliveryArgs,
  mayTeach,
  messageArgs,
  messageReach,
  personsTurn,
  noteDelivery,
  noteMessage,
  noteWork,
  questionLine,
  raisedFor,
  whoseNotes,
  requireAsked,
  requireCard,
  requireHandover,
  requireKeeper,
  runPerson,
  runStands,
  standingPassedOn,
  teachArgs,
  turnAccess,
  turnCaller,
  workArgs,
  type TurnRef,
} from "./origin";
import { viewerOf, worksWithBots } from "../access/filters";
import { mailOfDelivery } from "../mail/desk";
import { askerOf, standingOf } from "../access/authority";
import {
  pluginEnvelope,
  type Invocation,
  type PluginAnswer,
  type PluginRoute,
  type Run,
} from "./callbacks";
import type { CompanySource } from "./installations";
import { lookRaising } from "./looks";
import { botIdOf, companyBot, discoverBots } from "./identity";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFile, stat, unlink, utimes } from "node:fs/promises";

import { company, teammates, type HermesHub } from "@novogent/hermes";
import type { CallSession } from "@novogent/memory";
import { z } from "zod";

import {
  discoverActions,
  findActionArgs,
  requestScan,
  requestScanArgs,
  requestSecret,
  requestSecretArgs,
  runAction,
  runActionArgs,
} from "../bot-calls";
import type { Person, ServerContext } from "../context";
import { offerSettings, offerSettingsArgs } from "../settings-offers";
import { profileNameSchema } from "../schemas/bots";
import type { PageProof } from "../schemas/pages";
import {
  decisionDesk,
  escalationArgs,
  findPrecedents,
  heldSendArgs,
  precedentArgs,
  recordArgs,
  reviewArgs,
  takeoverArgs,
} from "./decisions";
import { actionArgs, recordActions } from "./actions";
import { keepAnswerPatterns } from "./answers";
import { changeNote } from "./card-runs";
import { noteSteps } from "./card-steps";
import { cardDesk, raiseCardArgs } from "./cards";
import { ToolRefusal } from "./desk";
import { lastingPermissions, requirePermission, standingAccess } from "./standing-permissions";
import { tiePromptFiles } from "./files";
import { goalDesk, reportArgs } from "./goals";
import { assignCall, assignParts } from "./work-plans";
import { directoryArgs, organizationDesk } from "./organization";
import { pageProofs } from "./page-proofs";
import { autonomyOf } from "./autonomy";
import { readPolicy } from "./policy";
import {
  checkReply,
  replyArgs,
  replyFiles,
  type ReplyFiles,
  type ReplyMarkdown,
  type ViewNamed,
} from "./replies";
import { publishArgs, reportDesk } from "./reports";
import { onboardingNote } from "./onboarding";
import { rulesNote } from "./rules";
import { askTeammate, teammateArgs } from "./teammates";
import { workLimitDesk } from "./work-limits";
import {
  MEMORY_OPS,
  MEMORY_ROUTE,
  memoryOp,
  memoryToolCalls,
  memoryMoment,
  runMemoryOp,
  runMemoryTool,
} from "../memory/channel";

// The channel from Novogent's Hermes plugin to this server (ADR-024): the server holding it writes
// its loopback address, a fresh token and its pid to `novogent/server.json` in the Hermes root, and
// the plugin's tools call it with that token and the calling profile's name.

/** Where the plugin's tools call; outside `/rpc`, which serves people. */
export const TOOL_ROUTE = "/plugin/tools/:name";
export { MEMORY_ROUTE };
/** Where the plugin's `post_tool_call` hook sends a batch of a Bot's tool calls. */
export const ACTION_ROUTE = "/plugin/actions/record";
/** Where the plugin's `pre_llm_call` hook asks what a Bot's last reply could not show. */
export const REPLY_ROUTE = "/plugin/replies/check";
/** Where the plugin's `post_approval_response` hook sends the patterns an `always` answer kept. */
export const APPROVAL_ROUTE = "/plugin/approvals/record";

const approvalArgs = z.strictObject({
  request: z.string().min(1).max(512),
  patterns: z.array(z.string().min(1).max(500)).min(1).max(20),
});

/** The tools a Bot calls through the plugin, each with its arguments. */
const toolCall = z.discriminatedUnion("name", [
  z.object({
    name: z.literal("check_authority"),
    /**
     * `revision` is null on a home the company does not manage from here. `acts` is for a call that
     * will take the rights behind the turn, which is tied to its start now. `starts` is for a turn
     * as it begins, which counts for the owners' limit when no person started it.
     */
    args: z.strictObject({
      revision: z.uuid().nullable(),
      acts: z.boolean().optional(),
      starts: z.boolean().optional(),
    }),
  }),
  z.object({ name: z.literal("note_work"), args: workArgs }),
  z.object({ name: z.literal("note_message"), args: messageArgs }),
  z.object({ name: z.literal("note_delivery"), args: deliveryArgs }),
  z.object({ name: z.literal("may_teach"), args: teachArgs }),
  z.object({ name: z.literal("whose_notes"), args: z.strictObject({}) }),
  z.object({ name: z.literal("work_rules"), args: z.strictObject({}) }),
  z.object({ name: z.literal("onboarding_note"), args: z.strictObject({}) }),
  /** What the run of a card or a routine is told of it; and whether a card may end this way. */
  z.object({
    name: z.literal("run_note"),
    // When the routine's run before this one began, if that one did not finish (ms).
    args: z.strictObject({ failed_at: z.number().int().positive().nullish() }),
  }),
  z.object({ name: z.literal("end_card"), args: endCardArgs }),
  z.object({ name: z.literal("record_decision"), args: recordArgs }),
  z.object({ name: z.literal("escalate"), args: escalationArgs }),
  z.object({ name: z.literal("find_precedent"), args: precedentArgs }),
  z.object({ name: z.literal("report_metric"), args: reportArgs }),
  z.object({ name: z.literal("assign_work"), args: assignCall }),
  z.object({ name: z.literal("hold_send"), args: heldSendArgs }),
  z.object({ name: z.literal("publish_report"), args: publishArgs }),
  z.object({ name: z.literal("ask_to_take_over"), args: takeoverArgs }),
  z.object({ name: z.literal("ask_teammate"), args: teammateArgs }),
  z.object({ name: z.literal("ask_review"), args: reviewArgs }),
  z.object({ name: z.literal("raise_card"), args: raiseCardArgs }),
  z.object({ name: z.literal("update_directory"), args: directoryArgs }),
  z.object({ name: z.literal("find_novogent_action"), args: findActionArgs }),
  z.object({ name: z.literal("run_novogent_action"), args: runActionArgs }),
  z.object({ name: z.literal("request_secret"), args: requestSecretArgs }),
  z.object({ name: z.literal("request_scan"), args: requestScanArgs }),
  z.object({ name: z.literal("offer_settings"), args: offerSettingsArgs }),
  ...memoryToolCalls,
]);
type ToolCall = z.infer<typeof toolCall>;
const TOOL_NAMES: ReadonlySet<string> = new Set(
  toolCall.options.map((each) => each.shape.name.value),
);

/** The card or routine a call's run works on; null in a chat, or when the card cannot be told. */
async function workOfRun(
  source: CompanySource,
  botId: string,
  run: Run | null | undefined,
): Promise<SendWork | null> {
  if (run?.kind === "routine") return { kind: "routine", id: run.id };
  if (run?.kind !== "card") return null;
  // Whether a message may go out never waits on this record.
  const id = await workerCardId(source, botId, run.id).catch(() => null);
  return id === null ? null : { kind: "card", id };
}

/** Why a turn nobody started has to wait for the owners' limit; null when it may run. */
async function startWaits(
  source: CompanySource,
  botId: string,
  {
    turn,
    chat,
    run,
  }: { turn: string; chat: string | null | undefined; run: Run | null | undefined },
  proof: PluginOrigin["proof"],
): Promise<string | null> {
  const desk = workLimitDesk(source);
  // A run is one start however many turns it takes, and each has a session of its own.
  if (run) return desk.admit(botId, { turn: chat ?? turn, kind: run.kind, workId: run.id });
  const delivery = teammates.deliveryOf(await proof("starting"));
  // A mail is its writer's own message, which `MAILS_AN_HOUR` bounds.
  if (delivery === null || (await mailOfDelivery(source.db, delivery)) !== undefined) return null;
  return desk.admit(botId, { turn, kind: "teammate", workId: "" });
}

const callSchema = pluginEnvelope.extend({ profile: profileNameSchema });

/** The server's end of the channel: the token it writes while it holds `server.json`. */
export interface ToolChannel {
  readonly token: string;
  identify(profile: string): Promise<string>;
  /** Whether `server.json` names this server now; Bots' calls reach it only then. */
  holding(): boolean;
  /** Reads the file once: steps back when another server took it, takes it when its holder is gone. */
  check(): Promise<void>;
  /** Stops checking and removes the file while it is still this server's. */
  close(): Promise<void>;
}

const holderSchema = z.object({ token: z.string(), pid: z.number().int().positive() });

/** How often a server reads the file: the holder marks it as alive, a waiting server looks for a gap. */
const CHECK_MS = 5_000;
/**
 * A holder that has not marked the file for this long is gone even when its pid is running: after
 * a restart of the machine the pid in the file can name another process.
 */
const STALE_MS = 30_000;

/**
 * Opens the plugin's channel to this server: `server.json` with its loopback address, a new token
 * and its pid. One running server holds the file on a Hermes root. A server waits while another
 * holds it and takes it once that one stops, and `take` takes it at once (a test stack beside a
 * development server, which its restarts then leave alone). `onHold` runs each time it takes it.
 */
export async function openToolChannel(
  hub: HermesHub,
  options: {
    port: number;
    take?: boolean;
    onHold?: () => Promise<void>;
    /** Runs at each regular check while this server holds the channel, never twice at a time. */
    whileHeld?: () => Promise<void>;
    log?: (line: string) => void;
    checkMs?: number;
    /** A companion proves its local profile. Only the company maps a proof to a Bot. */
    companion?: string;
  },
): Promise<ToolChannel> {
  const log = options.log ?? (() => {});
  let token = "";
  let closed = false;
  const path = company.companyFilePath(hub, "server.json");
  let holds = false;
  let waiting = false;
  let running: Promise<void> = Promise.resolve();
  let publishing: Promise<void> = Promise.resolve();
  let keeping: Promise<void> | null = null;
  tiePromptFiles(hub, () => holds);

  // Publishing to every profile may outlast STALE_MS. Serialize those writes separately
  // so the regular check can mark the file and detect a takeover during publication.
  const took = () => {
    if (closed) return;
    holds = true;
    const grant = token;
    publishing = publishing
      .then(() => {
        if (!closed && holds && token === grant) return options.onHold?.();
      })
      .catch((error: unknown) => {
        log(`company: the prompt files were not written (${String(error)})`);
      });
  };
  // Not awaited by the check, which must go on marking the file in time.
  const keep = () => {
    if (closed || !options.whileHeld) return;
    keeping ??= options
      .whileHeld()
      .catch((error: unknown) => log(`company: the prompt files were not kept (${String(error)})`))
      .finally(() => (keeping = null));
  };
  const hold = async () => {
    if (closed) return;
    token = randomBytes(32).toString("base64url");
    const content = { url: `http://127.0.0.1:${options.port}`, token, pid: process.pid };
    await company.writeCompanyFile(hub, "server.json", `${JSON.stringify(content)}\n`);
    // Two servers that found the holder gone at once both write; the later rename holds.
    if ((await holderOf(path))?.token === token) took();
  };
  const once = async () => {
    const holder = await holderOf(path);
    if (closed) return;
    if (token && holder?.token === token) {
      const now = new Date();
      await utimes(path, now, now).catch(() => {});
      if (holds) keep();
      else took();
      return;
    }
    holds = false;
    token = "";
    if (holder && alive(holder.pid) && Date.now() - holder.marked < STALE_MS) {
      if (!waiting)
        log(`company: the Bots' channel is held by Novogent server pid ${holder.pid}; waiting`);
      waiting = true;
      return;
    }
    await hold();
    if (holds && waiting) log("company: the Bots' channel moved to this server");
    waiting = !holds;
  };
  const check = () => {
    running = running.then(once, once);
    return running;
  };

  if (options.take) await hold();
  else await check();
  const timer = setInterval(() => {
    check().catch((error: unknown) =>
      log(`company: the Bots' channel was not read (${String(error)})`),
    );
  }, options.checkMs ?? CHECK_MS);
  timer.unref();
  // `onHold` goes through every Bot, and the plugin already calls the address in the file: a caller
  // that waited for it here would refuse every Bot until then.
  return {
    get token() {
      return token;
    },
    holding: () => !closed && holds,
    async identify(profile) {
      const grant = token;
      const active = async () =>
        (await holderOf(path))?.token === grant && !closed && holds && token === grant;
      if (!(await active())) throw new Error("Inactive channel");
      let source: string;
      if (options.companion) {
        const home = await hub.discover([profile]);
        const found = home.profiles.find((item) => item.profile.name === profile);
        if (home.identity !== options.companion || !found) throw new Error("Unknown profile");
        source = found.proof;
      } else {
        await discoverBots(hub);
        source = botIdOf(hub, profile);
      }
      if (!(await active())) throw new Error("Inactive channel");
      return source;
    },
    async check() {
      await check();
      await publishing;
      await keeping;
    },
    async close() {
      closed = true;
      holds = false;
      clearInterval(timer);
      await running.catch(() => {});
      await publishing;
      await keeping;
      if (token && (await holderOf(path))?.token === token) await unlink(path).catch(() => {});
      token = "";
    },
  };
}

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

const sameToken = (given: string, expected: string): boolean => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

const answer = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * A refusal for a call that is not the plugin's: only a request from this machine, not relayed by a
 * proxy, that carries the channel's token gets through.
 */
function refuseCaller(
  request: Request,
  options: { remote: string | undefined; channel: ToolChannel | null },
): Response | null {
  const { channel } = options;
  const relayed = [
    "forwarded",
    "x-forwarded-for",
    "x-forwarded-host",
    "x-forwarded-proto",
    "cf-connecting-ip",
    "x-real-ip",
    "cookie",
    "origin",
  ].some((key) => request.headers.has(key));
  if (!options.remote || !LOOPBACK.has(options.remote) || relayed)
    return answer(403, { ok: false, error: "Tool calls come from this machine only." });
  const bearer = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!channel?.holding() || !bearer || !sameToken(bearer, channel.token))
    return answer(401, { ok: false, error: "The Novogent token is missing or out of date." });
  return null;
}

export interface PluginServices {
  server: ServerContext;
  markdown: (text: string) => ReplyMarkdown;
  viewNamed: ViewNamed;
}

export interface PluginOrigin {
  signal: AbortSignal;
  /**
   * The submission of the person's message whose turn the call's session has at that moment, by
   * default the one running now.
   */
  proof: (at?: TurnMoment) => Promise<string | null>;
  /** Refuses once the Bot's home is no longer the one that made the call. */
  verify?: () => Promise<void>;
  files: () => Promise<ReplyFiles>;
}

export type PluginEndpoint = { channel: ToolChannel | null } & (
  | { services: PluginServices }
  | { forward: (call: Invocation, signal: AbortSignal) => Promise<PluginAnswer> }
);

function parseCall(route: PluginRoute, args: Record<string, unknown>) {
  switch (route.kind) {
    case "tool":
      return { kind: route.kind, value: toolCall.parse({ name: route.name, args }) };
    case "memory":
      return { kind: route.kind, value: memoryOp.parse({ op: route.op, args }) };
    case "actions":
      return { kind: route.kind, value: actionArgs.parse(args) };
    case "approval":
      return { kind: route.kind, value: approvalArgs.parse(args) };
    case "reply":
      return { kind: route.kind, value: replyArgs.parse(args) };
  }
}

async function executeCall(
  services: PluginServices,
  bot: string,
  session: CallSession,
  origin: PluginOrigin,
  call: ReturnType<typeof parseCall>,
  input: Envelope,
): Promise<Record<string, unknown>> {
  const { server } = services;
  const asking = async (at?: TurnMoment): Promise<Person | null> => {
    const person = await turnPerson(server.db, () => origin.proof(at));
    await origin.verify?.();
    return person;
  };
  switch (call.kind) {
    case "tool":
      return { result: await runTool(server, bot, call.value, session, origin, input) };
    case "memory":
      return runMemoryOp(server, bot, call.value, session.id, {
        caller: async () => {
          const person = await asking(memoryMoment(call.value));
          if (person && session.id) return personsTurn(server, bot, session.id, person);
          return person || !(input.run || input.sender)
            ? { profile: bot, person }
            : turnCaller(server, bot, input, origin.proof);
        },
        run: input.run,
      });
    case "actions":
      await recordActions(
        server.db,
        bot,
        call.value,
        undefined,
        await noteSteps(server, bot, call.value),
      );
      return {};
    case "approval":
      return { kept: await keepAnswerPatterns(server.db, bot, call.value) };
    case "reply": {
      const draw = async (proof: PageProof) => {
        const person = await asking();
        return person ? pageProofs(server.db).draw(person.id, proof) : null;
      };
      return {
        ...(await checkReply(await origin.files(), bot, call.value.text, {
          db: server.db,
          markdown: services.markdown,
          viewNamed: services.viewNamed,
          draw: call.value.draw ? draw : null,
        })),
      };
    }
  }
}

type Envelope = z.infer<typeof pluginEnvelope> & { route: PluginRoute };

/** Both transports run the same validators, procedures and audit writers. */
export async function executePlugin(
  services: PluginServices,
  bot: string,
  origin: PluginOrigin,
  input: Envelope,
): Promise<PluginAnswer> {
  const session = { id: input.session ?? null, title: input.session_title ?? null };
  let call: ReturnType<typeof parseCall>;
  try {
    call = parseCall(input.route, input.args);
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, status: 422, error: problem(error) };
    throw error;
  }
  try {
    return {
      ok: true,
      body: await executeCall(services, bot, session, origin, call, input),
    };
  } catch (error) {
    if (error instanceof ToolRefusal) return { ok: false, status: 422, error: error.message };
    throw error;
  }
}

/** No HTTP header, grant or claimed company identity is part of a forwarded call. */
export async function handlePluginCall(
  request: Request,
  route: PluginRoute,
  options: PluginEndpoint & { remote: string | undefined },
): Promise<Response> {
  const refused = refuseCaller(request, options);
  if (refused) return refused;
  const { channel } = options;
  if (route.kind === "tool" && !TOOL_NAMES.has(route.name))
    return answer(404, { ok: false, error: `No tool named ${route.name}.` });
  if (route.kind === "memory" && !MEMORY_OPS.has(route.op))
    return answer(404, { ok: false, error: `No memory call named ${route.op}.` });
  const grant = channel?.token;
  const body = callSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return answer(422, { ok: false, error: problem(body.error) });
  const { profile, ...fields } = body.data;
  const source = await channel?.identify(profile).catch(() => null);
  if (!channel?.holding() || grant !== channel.token)
    return answer(401, { ok: false, error: "The Novogent token is out of date." });
  if (!source) return answer(403, { ok: false, error: "Unknown Bot on this installation." });
  const input = { ...fields, route };
  let result: PluginAnswer;
  if ("forward" in options) {
    try {
      parseCall(route, fields.args);
    } catch (error) {
      if (error instanceof z.ZodError) return answer(422, { ok: false, error: problem(error) });
      throw error;
    }
    result = await options.forward(
      { ...input, target: { name: profile, proof: source } },
      request.signal,
    );
  } else {
    const { hermes } = options.services.server;
    const origin: PluginOrigin = {
      signal: request.signal,
      proof: async (at = "running") => {
        if (!fields.session) return null;
        const bot = companyBot(await hermes(source), source);
        return submissionAt(bot, fields.session, at);
      },
      files: async () => {
        const hub = await hermes(source);
        return replyFiles(hub, companyBot(hub, source));
      },
    };
    result = await executePlugin(options.services, source, origin, input);
  }
  return result.ok
    ? answer(200, { ...result.body, ok: true })
    : answer(result.status, { ok: false, error: result.error });
}

/** A refusal that names the fields, so the Bot can correct its call. */
function problem(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      // A tool's own arguments are named as the Bot wrote them, without the envelope's `args`.
      const path = issue.path[0] === "args" ? issue.path.slice(1) : issue.path;
      const field = path.join(".") || "body";
      return issue.message.endsWith(" received undefined")
        ? `${field}: missing`
        : `${field}: ${issue.message}`;
    })
    .join("; ");
}

async function runTool(
  options: ServerContext,
  profile: string,
  call: ToolCall,
  session: CallSession,
  { proof, verify, signal }: PluginOrigin,
  { event_id: event, ...input }: TurnRef & { event_id?: string | undefined },
): Promise<Record<string, unknown>> {
  signal.throwIfAborted();
  const caller = async () => {
    const found = await turnCaller(options, profile, input, proof);
    await verify?.();
    return found;
  };
  /** Somebody outside may have written what the turn follows; one nobody stands behind says not who. */
  const wordsMayBeOutside = async () => {
    const { person, work } = await caller();
    return !person && (!work || work.outside === true);
  };
  const desk = decisionDesk(options);
  /** The card a tool names: the run's own, or one the turn may `use` or `steer` as on the board. */
  const cardOf = async (card: string, as: "use" | "steer") =>
    input.run?.kind === "card" && input.run.id === card
      ? workerCardId(options, profile, card)
      : requireCard(options, await caller(), card, as);
  const origin = async (card?: string, as: "use" | "steer" = "use") => {
    const card_id = card ? await cardOf(card, as) : undefined;
    const result =
      session.id && !card
        ? await runTeammateAction(options, profile, { op: "origin", session: session.id }, signal)
        : null;
    const topic = result?.op === "origin" ? result.topic : null;
    return { card_id, topic, sourceEvent: event, forUser: card ? null : await inChatOf(topic) };
  };
  /**
   * Where a held send waits, by its conversation alone: the Bot calls it again in the turn that
   * brings the answer, which nobody wrote, and it has to find the same draft.
   */
  const heldFor = async () => {
    const { id, title = null } = session;
    if (!id) return { topic: null, forUser: null };
    const found = await runTeammateAction(options, profile, { op: "origin", session: id }, signal);
    const topic = found.op === "origin" ? found.topic : null;
    return { topic, forUser: await raisedFor(options, profile, { id, title }, topic) };
  };
  /** The person whose conversation the call comes from; null for a routine's or a card's run. */
  const inChatOf = async (topic: string | null) => {
    const { id, title = null } = session;
    if (input.run || !id) return null;
    const { person, work } = await caller();
    return (
      person?.id ??
      (work?.shared ? work.userId : await raisedFor(options, profile, { id, title }, topic))
    );
  };
  switch (call.name) {
    case "check_authority": {
      const { session: chat, turn, run } = input;
      // Read first: a publication that ends during the check still explains its answer.
      const pending = publicationPending(options.db);
      if (!(await currentAuthority(options, profile, call.args.revision)))
        return { allowed: false, ...(pending ? { changing: true } : {}) };
      const stands = run
        ? await runStands(options, profile, run)
        : !chat || (await chatStands(options, profile, chat));
      if (!stands) return { allowed: false, withdrawn: true };
      // A routine or a card starts in Hermes, past the check a message gets before it is sent.
      if (run)
        await requireApart(options, profile, { asker: await runPerson(options, profile, run) });
      // A turn that could not be tied yet stays untied, and then acts for nobody.
      if (call.args.acts && chat && turn)
        await tieTurn(options.db, { botId: profile, session: chat, turn }, proof).catch(() => {});
      if (call.args.starts && turn) {
        // A count that cannot be kept never stops a Bot.
        const waits = await startWaits(options, profile, { turn, chat, run }, proof).catch(
          () => null,
        );
        if (waits) return { allowed: false, waits };
      }
      return { allowed: true };
    }
    case "note_work":
      return noteWork(options, await caller(), call.args);
    case "note_message":
      return noteMessage(options, await caller(), call.args, input);
    case "note_delivery":
      return noteDelivery(options, profile, call.args, input);
    case "may_teach":
      return mayTeach(options, await caller(), call.args, input.run);
    case "work_rules": {
      const writer = input.run ? null : await turnPerson(options.db, () => proof("starting"));
      if (!writer || !input.session) return rulesNote(options.db, await caller());
      const turn = await personsTurn(options, profile, input.session, writer);
      await verify?.();
      return rulesNote(options.db, turn);
    }
    case "onboarding_note": {
      if (input.run || !input.session) return { text: "" };
      const person = await turnPerson(options.db, () => proof("starting"));
      await verify?.();
      return onboardingNote(options, profile, input.session, person);
    }
    case "run_note": {
      const { run } = input;
      const own = input.session ?? null;
      if (run?.kind === "routine") {
        const { failed_at: failedAt } = call.args;
        if (!failedAt) return { text: "" };
        return {
          text: await routineSendsNote(options.db, run.id, { failedAt, session: own }),
        };
      }
      if (run?.kind !== "card") return { text: "" };
      const id = await workerCardId(options, profile, run.id);
      const { detail } = await nativeCard(options, id);
      const told = await Promise.all([
        changeNote(options.db, id),
        checkNote(options, id),
        cardSendsNote(options.db, { id, detail }, own),
      ]);
      return { text: told.filter(Boolean).join("\n\n") };
    }
    case "end_card":
      return endCard(options, profile, input.run, call.args);
    case "whose_notes": {
      const person = await turnPerson(options.db, () => proof("starting"));
      await verify?.();
      return whoseNotes(options, { profile, person }, input.session);
    }
    case "memory_search":
    case "memory_save":
    case "memory_share":
    case "memory_update":
    case "memory_forget":
    case "memory_ask":
    case "memory_sessions":
    case "memory_read_session":
    case "memory_consolidate":
      return runMemoryTool(options, profile, call, session, {
        // A teammate reads this answer, so its question opens no memory of the person behind it.
        caller: async () =>
          isAsked(options.db, profile, input) ? { profile, person: null } : caller(),
        run: input.run,
      });
    // Every Bot follows a recorded decision as a precedent, also in a turn with a person's rights.
    case "record_decision": {
      const asking = await caller();
      await requireAsked(options, asking);
      const { under, amount } = call.args;
      if (under) await requirePermission(options, asking, under, amount);
      return desk.record(profile, { ...call.args, ...(await origin(call.args.card_id)) });
    }
    // The answer goes to the card as words its Bot works on.
    case "escalate":
      return desk.escalate(profile, {
        ...call.args,
        ...(await origin(call.args.card_id, "steer")),
        outside: await wordsMayBeOutside(),
      });
    case "report_metric":
      await requireAsked(options, await caller());
      return goalDesk(options).report(profile, call.args);
    case "assign_work": {
      const asking = await caller();
      const { args } = call;
      for (const { assignee, checked_by: checker } of "parts" in args ? args.parts : [args]) {
        if (assignee !== profile) await requireHandover(options, asking, assignee);
        if (checker) await requireHandover(options, asking, checker);
      }
      const standing = standingOf({ session: null, bot: asking });
      const turn = input.turn ? `${input.session ?? ""}:${input.turn}` : null;
      if (!("parts" in args)) return goalDesk(options).assign(profile, args, standing, turn);
      const { topic } = await origin();
      return assignParts(options, profile, args, standing, { turn, topic });
    }
    case "hold_send": {
      const { turn } = input;
      if (session.id && turn)
        await tieTurn(options.db, { botId: profile, session: session.id, turn }, proof).catch(
          () => {},
        );
      const asking = await caller();
      const standing = (await standingAccess(options, asking)) !== null;
      // Words somebody outside may have written never send a message by themselves, and a turn
      // nobody is known to stand behind may hold such words.
      const asked = asking.person !== null || (asking.work && !asking.work.outside);
      const open =
        asked === true &&
        !(await readPolicy(options.db)).policy.holdSends &&
        (await autonomyOf(options.db, profile)) !== "guided";
      return desk.holdSend(profile, call.args, {
        ...(await heldFor()),
        standing,
        open,
        work: await workOfRun(options, profile, input.run),
        session: session.id ?? null,
      });
    }
    case "publish_report":
      await requireAsked(options, await caller());
      return reportDesk(options.db).publish(
        profile,
        call.args.card_id
          ? { ...call.args, card_id: await cardOf(call.args.card_id, "use") }
          : call.args,
      );
    case "ask_to_take_over":
      return desk.askTakeover(profile, call.args, await origin());
    case "ask_teammate":
      return askTeammate(options, profile, call.args, {
        session: session.id,
        turn: input.turn,
        reach: async () => messageReach(options, await caller()),
        asker: async () => askerOf({ session: null, bot: await caller() }),
        standing: async () => standingPassedOn(options, await caller()),
        line: await questionLine(options, await caller(), input),
        byPerson: async () => (await caller()).person !== null,
        signal,
      });
    case "ask_review":
      return desk.askReview(profile, {
        ...call.args,
        ...(await origin(call.args.card_id, "steer")),
      });
    case "raise_card": {
      // What a person's own look raises is theirs alone, whatever card it names.
      const looker = await lookRaising(options, profile, input.run ?? undefined);
      const { forUser } = await origin(call.args.card_id);
      return cardDesk(options).raiseByBot(
        profile,
        { ...call.args, card_id: looker === null ? call.args.card_id : undefined },
        looker ?? forUser,
      );
    }
    case "update_directory":
      await requireKeeper(options, await caller());
      return organizationDesk(options).keep(profile, call.args);
    case "find_novogent_action":
      return discoverActions(options, await caller(), call.args);
    case "run_novogent_action":
      return runAction(
        options,
        { ...(await caller()), session: session.id, run: input.run ?? null },
        call.args,
        signal,
      );
    case "request_secret":
      return requestSecret(await caller(), call.args);
    case "request_scan":
      return requestScan(await caller(), call.args);
    case "offer_settings":
      return offerSettings(await caller(), call.args);
    case "find_precedent": {
      const asking = await caller();
      const access = await turnAccess(options, asking);
      const standing = await standingAccess(options, asking);
      const permissions = standing ? await lastingPermissions(options.db, profile, standing) : [];
      const precedents = await findPrecedents(options.db, call.args.query, {
        ...worksWithBots(access),
        viewer: await viewerOf(options.db, access),
      });
      return {
        ...(permissions.length > 0 ? { permissions } : {}),
        precedents,
        message: [
          permissions.length > 0
            ? "A person left the kinds of decision under permissions to you: when one covers this case, decide it yourself, record it with record_decision and that permission's id as under, and do not escalate."
            : "",
          precedents.length > 0
            ? "When one of these is the same kind of case, a person decided it (by_person) and nobody reversed it, follow it one level lower: decide, record it with record_decision and name the earlier decision there, instead of escalating. The search matches words, so read whether the case is the same."
            : "No earlier decision matches; decide by the operating policy.",
        ]
          .filter(Boolean)
          .join(" "),
      };
    }
  }
}

/** The server named in `server.json` and when it last marked the file; null when there is none. */
async function holderOf(path: string) {
  try {
    const [text, info] = await Promise.all([readFile(path, "utf8"), stat(path)]);
    const parsed = holderSchema.safeParse(JSON.parse(text));
    return parsed.success ? { ...parsed.data, marked: info.mtimeMs } : null;
  } catch {
    return null;
  }
}

/** Whether a process runs under `pid`; one of another OS user's still runs. */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}
