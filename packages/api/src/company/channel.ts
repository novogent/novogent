import { botIdOf, companyBot, discoverBots } from "./identity";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFile, stat, unlink, utimes } from "node:fs/promises";

import type { Database } from "@novogent/db";
import { company, submissionAuthor, type HermesHub } from "@novogent/hermes";
import type { CallSession } from "@novogent/memory";
import { z } from "zod";

import {
  findActionArgs,
  findActions,
  requestScan,
  requestScanArgs,
  requestSecret,
  requestSecretArgs,
  runAction,
  runActionArgs,
  turnPerson,
} from "../bot-calls";
import type { ServerContext } from "../context";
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
import { cardDesk, raiseCardArgs } from "./cards";
import { ToolRefusal } from "./desk";
import { tiePromptFiles } from "./files";
import { assignArgs, goalDesk, reportArgs } from "./goals";
import { directoryArgs, organizationDesk } from "./organization";
import { pageProofs, type PageProofs } from "./page-proofs";
import { checkReply, replyArgs, type ReplyMarkdown, type ViewNamed } from "./replies";
import { publishArgs, reportDesk } from "./reports";
import { askTeammate, teammateArgs } from "./teammates";
import {
  MEMORY_OPS,
  MEMORY_ROUTE,
  memoryOp,
  memoryToolCalls,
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

const approvalArgs = z.object({ patterns: z.array(z.string().min(1).max(500)).min(1).max(20) });

/** The tools a Bot calls through the plugin, each with its arguments. */
const toolCall = z.discriminatedUnion("name", [
  z.object({ name: z.literal("record_decision"), args: recordArgs }),
  z.object({ name: z.literal("escalate"), args: escalationArgs }),
  z.object({ name: z.literal("find_precedent"), args: precedentArgs }),
  z.object({ name: z.literal("report_metric"), args: reportArgs }),
  z.object({ name: z.literal("assign_work"), args: assignArgs }),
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
  ...memoryToolCalls,
]);
type ToolCall = z.infer<typeof toolCall>;
const TOOL_NAMES: ReadonlySet<string> = new Set(
  toolCall.options.map((each) => each.shape.name.value),
);

const callSchema = z.strictObject({
  /** The calling Bot, as Hermes names the profile the turn runs for. */
  profile: profileNameSchema,
  /** The calling turn's session, as Hermes names it to the tool. */
  session: z.string().max(200).nullish(),
  /** That session's title; a group member's room session names its group in it. */
  session_title: z.string().max(300).nullish(),
  args: z.record(z.string(), z.unknown()).default({}),
});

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
    log?: (line: string) => void;
    checkMs?: number;
  },
): Promise<ToolChannel> {
  const log = options.log ?? (() => {});
  let token = "";
  let closed = false;
  const path = company.companyFilePath(hub, "server.json");
  let holds = false;
  let waiting = false;
  let running: Promise<void> = Promise.resolve();
  tiePromptFiles(hub, () => holds);

  const took = async () => {
    if (closed) return;
    holds = true;
    await options.onHold?.().catch((error: unknown) => {
      log(`company: the prompt files were not written (${String(error)})`);
    });
  };
  const hold = async () => {
    if (closed) return;
    token = randomBytes(32).toString("base64url");
    const content = { url: `http://127.0.0.1:${options.port}`, token, pid: process.pid };
    await company.writeCompanyFile(hub, "server.json", `${JSON.stringify(content)}\n`);
    // Two servers that found the holder gone at once both write; the later rename holds.
    if ((await holderOf(path))?.token === token) await took();
  };
  const once = async () => {
    const holder = await holderOf(path);
    if (closed) return;
    if (token && holder?.token === token) {
      const now = new Date();
      await utimes(path, now, now).catch(() => {});
      if (!holds) await took();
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
      await discoverBots(hub);
      if (!(await active())) throw new Error("Inactive channel");
      return botIdOf(hub, profile);
    },
    check,
    async close() {
      closed = true;
      holds = false;
      clearInterval(timer);
      await running.catch(() => {});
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

/**
 * A plugin call through the tool route's checks, in order: the caller (`refuseCaller`), a name the
 * route does not serve (`missing`, a 404), then the envelope and its arguments read by `schema`
 * from what `input` makes of them. Returns the refusal to answer with, or the call.
 */
async function readCall<T>(
  request: Request,
  options: { remote: string | undefined; channel: ToolChannel | null },
  read: {
    schema: z.ZodType<T>;
    input?: (args: Record<string, unknown>) => unknown;
    missing?: string;
  },
): Promise<Response | { call: z.infer<typeof callSchema>; botId: string; args: T }> {
  const refused = refuseCaller(request, options);
  if (refused) return refused;
  if (read.missing) return answer(404, { ok: false, error: read.missing });
  const grant = options.channel?.token;
  const body = callSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return answer(422, { ok: false, error: problem(body.error) });
  const args = read.schema.safeParse(read.input ? read.input(body.data.args) : body.data.args);
  if (!args.success) return answer(422, { ok: false, error: problem(args.error) });
  const botId = await options.channel?.identify(body.data.profile).catch(() => null);
  if (grant !== options.channel?.token || !options.channel?.holding())
    return answer(401, { ok: false, error: "The Novogent token is out of date." });
  if (!botId) return answer(403, { ok: false, error: "Unknown Bot on this installation." });
  return { call: body.data, botId, args: args.data };
}

/**
 * Answers one call of Novogent's memory provider around a turn (`MEMORY_ROUTE`), with the tool
 * route's checks. Memory that is off or unreachable answers with nothing to add.
 */
export async function handleMemoryCall(
  request: Request,
  options: {
    op: string;
    remote: string | undefined;
    channel: ToolChannel | null;
    db: Database;
    hermes: ServerContext["hermes"];
  },
): Promise<Response> {
  const read = await readCall(request, options, {
    schema: memoryOp,
    input: (args) => ({ op: options.op, args }),
    missing: MEMORY_OPS.has(options.op) ? undefined : `No memory call named ${options.op}.`,
  });
  if (read instanceof Response) return read;
  const result = await runMemoryOp(options, read.botId, read.args, read.call.session ?? null);
  return answer(200, { ok: true, ...result });
}

/** Keeps one batch of a Bot's tool calls from the plugin's hook, with the tool route's checks. */
export async function handleActionRecord(
  request: Request,
  options: { remote: string | undefined; channel: ToolChannel | null; db: Database },
): Promise<Response> {
  const read = await readCall(request, options, { schema: actionArgs });
  if (read instanceof Response) return read;
  await recordActions(options.db, read.botId, read.args);
  return answer(200, { ok: true });
}

/** Attaches the patterns an `always` approval kept to the answer, with the tool route's checks. */
export async function handleApprovalRecord(
  request: Request,
  options: { remote: string | undefined; channel: ToolChannel | null; db: Database },
): Promise<Response> {
  const read = await readCall(request, options, { schema: approvalArgs });
  if (read instanceof Response) return read;
  const kept = await keepAnswerPatterns(options.db, read.botId, read.args.patterns);
  return answer(200, { ok: true, kept });
}

/**
 * Answers how a Bot's reply comes out in the chat, with the tool route's checks: its last one before
 * a turn, or with `draw` one it has not sent, whose pages are drawn first by an open app of the
 * person who started the turn (`PageProofs`). A routine, a card or a group has no such person.
 */
export async function handleReplyCheck(
  request: Request,
  options: {
    remote: string | undefined;
    channel: ToolChannel | null;
    hermes: ServerContext["hermes"];
    markdown: (text: string) => ReplyMarkdown;
    viewNamed: ViewNamed;
    proofs?: PageProofs;
  },
): Promise<Response> {
  const read = await readCall(request, options, { schema: replyArgs });
  if (read instanceof Response) return read;
  const { session } = read.call;
  const hub = await options.hermes(read.botId);
  const draw = async (proof: PageProof) => {
    const running = session
      ? await companyBot(hub, read.botId)
          .runningSubmission(session)
          .catch(() => null)
      : null;
    const person = submissionAuthor(running)?.slice("person:".length);
    return person ? (options.proofs ?? pageProofs).draw(person, proof) : null;
  };
  const checked = await checkReply(hub, read.botId, read.args.text, {
    markdown: options.markdown,
    viewNamed: options.viewNamed,
    draw: read.args.draw ? draw : null,
  });
  return answer(200, { ok: true, ...checked });
}

/**
 * Answers one plugin tool call. Only a request from this machine, not relayed by a proxy, that
 * carries the channel's token reaches a tool; anything else is refused before the body is read.
 */
export async function handleToolCall(
  request: Request,
  options: {
    name: string;
    remote: string | undefined;
    channel: ToolChannel | null;
    /** What every procedure a Bot runs gets besides its caller. */
    server: ServerContext;
  },
): Promise<Response> {
  const { name } = options;
  const read = await readCall(request, options, {
    schema: toolCall,
    input: (args) => ({ name, args }),
    missing: TOOL_NAMES.has(name) ? undefined : `No tool named ${name}.`,
  });
  if (read instanceof Response) return read;

  try {
    const result = await runTool(options.server, read.botId, read.args, {
      id: read.call.session ?? null,
      title: read.call.session_title ?? null,
    });
    return answer(200, { ok: true, result });
  } catch (error) {
    if (error instanceof ToolRefusal) return answer(422, { ok: false, error: error.message });
    throw error;
  }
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
): Promise<Record<string, unknown>> {
  const desk = decisionDesk(options.db, options.hermes);
  const caller = () =>
    turnPerson(
      options.db,
      async () => companyBot(await options.hermes(profile), profile),
      session.id,
    );
  switch (call.name) {
    case "memory_search":
    case "memory_save":
    case "memory_update":
    case "memory_forget":
    case "memory_ask":
    case "memory_sessions":
    case "memory_read_session":
    case "memory_consolidate":
      return runMemoryTool(options, profile, call, session);
    case "record_decision":
      return desk.record(profile, call.args);
    case "escalate":
      return desk.escalate(profile, call.args);
    case "report_metric":
      return goalDesk(options.db, options.hermes).report(profile, call.args);
    case "assign_work":
      return goalDesk(options.db, options.hermes).assign(profile, call.args);
    case "hold_send":
      return desk.holdSend(profile, call.args);
    case "publish_report":
      return reportDesk(options.db).publish(profile, call.args);
    case "ask_to_take_over":
      return desk.askTakeover(profile, call.args);
    case "ask_teammate":
      return askTeammate(options.hermes, profile, call.args, session.id);
    case "ask_review":
      return desk.askReview(profile, call.args);
    case "raise_card":
      return cardDesk(options.db, options.hermes).raise(profile, call.args);
    case "update_directory":
      return organizationDesk(options.db, options.hermes).keep(profile, call.args);
    case "find_novogent_action":
      return findActions(call.args);
    case "run_novogent_action":
      return runAction(options, { profile, person: await caller() }, call.args);
    case "request_secret":
      return requestSecret({ person: await caller() }, call.args);
    case "request_scan":
      return requestScan({ person: await caller() }, call.args);
    case "find_precedent": {
      const precedents = await findPrecedents(options.db, call.args.query);
      return {
        precedents,
        message:
          precedents.length > 0
            ? "Follow a person's earlier decision on a similar case one level lower: decide and record it instead of escalating."
            : "No earlier decision matches; decide by the operating policy.",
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
