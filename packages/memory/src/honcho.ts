import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";

import { z } from "zod";

// The Honcho calls Novogent makes, over Honcho's v3 HTTP API, each answer parsed with zod. Novogent
// uses a small part of the API, so it keeps its own client instead of the SDK, which pins its own
// copy of zod and covers far more than this.

/** Where a Honcho is and the key Novogent calls it with. */
export interface HonchoAddress {
  url: string;
  key: string;
}

/** Honcho answered with an error status, or with a body that does not parse. */
export class HonchoError extends Error {
  override name = "HonchoError";
  readonly status: number | null;
  /** Whether Honcho may have kept what the call wrote. */
  readonly unsure: boolean;
  constructor(message: string, status: number | null, unsure = false) {
    super(message);
    this.status = status;
    this.unsure = unsure;
  }
}

/** Honcho could not be reached, or did not answer in time. */
export class HonchoUnreachable extends Error {
  override name = "HonchoUnreachable";
  /** Whether Honcho may have kept what the call wrote: false when the call never reached it. */
  readonly unsure: boolean;
  constructor(message: string, options: { cause: unknown; unsure?: boolean }) {
    super(message, { cause: options.cause });
    this.unsure = options.unsure ?? true;
  }
}

/** Failures of a connection that was never made, so nothing was sent over it. */
const NEVER_SENT: ReadonlySet<unknown> = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
]);

function neverSent(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : null;
  return typeof cause === "object" && cause !== null && "code" in cause
    ? NEVER_SENT.has(cause.code)
    : false;
}

/** Whether a failure is Honcho's: no answer, a refused key, a broken server or a body that does not parse. */
export const isOutage = (error: unknown): error is HonchoError | HonchoUnreachable =>
  error instanceof HonchoUnreachable ||
  (error instanceof HonchoError &&
    (error.status === null || error.status === 401 || error.status === 403 || error.status >= 500));

/** One call that fails among others is a slow moment; this many in a row is a Honcho that is down. */
const SILENT_AFTER = 3;

/** What the calls to one Honcho say of it, so an outage shows on a page and not in empty recalls alone. */
export class HonchoPulse {
  private failed = 0;
  private first = 0;

  heard(answered: boolean): void {
    if (answered) this.failed = 0;
    else if (this.failed++ === 0) this.first = Date.now();
  }

  /** When Honcho stopped answering, in milliseconds; null while it answers. */
  get silentSince(): number | null {
    return this.failed >= SILENT_AFTER ? this.first : null;
  }
}

interface HonchoOptions {
  timeoutMs?: number;
  fetch?: typeof fetch;
  pulse?: HonchoPulse;
}

export type KeyScopeProblem = "malformed" | "admin" | "narrow" | "wrongWorkspace";

/**
 * Why `key` is not a workspace-scoped key for `workspace`, or null when it is one. Novogent refuses
 * admin, peer, session and named-scope keys, so one area's key cannot reach another workspace.
 */
export function keyScopeProblem(key: string, workspace: string): KeyScopeProblem | null {
  const parts = key.split(".");
  if (parts.length !== 3) return "malformed";
  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8"));
  } catch {
    return "malformed";
  }
  if (typeof claims !== "object" || claims === null) return "malformed";
  const payload = claims as Record<string, unknown>;
  if (payload.ad === true) return "admin";
  if (payload.p !== undefined || payload.s !== undefined || payload.sc !== undefined)
    return "narrow";
  if (payload.w !== workspace) return "wrongWorkspace";
  return null;
}

/**
 * Whether the Honcho that keeps `secret` signed the key (HS256). `keyScopeProblem` reads only what a
 * key says of itself, which whoever answers on Honcho's port can write.
 */
export function signedWith(key: string, secret: string): boolean {
  const end = key.lastIndexOf(".");
  if (end < 0 || !secret) return false;
  const given = Buffer.from(key.slice(end + 1), "base64url");
  const right = createHmac("sha256", secret).update(key.slice(0, end)).digest();
  return given.length === right.length && timingSafeEqual(given, right);
}

/** Makes a workspace-scoped key for `workspace` using an admin key; the admin key is never stored. */
export async function createWorkspaceKey(
  address: HonchoAddress,
  workspace: string,
  options: { timeoutMs?: number; fetch?: typeof fetch } = {},
): Promise<string> {
  const run = options.fetch ?? fetch;
  let response: Response;
  try {
    response = await run(
      `${address.url.replace(/\/+$/, "")}/v3/keys?workspace_id=${encodeURIComponent(workspace)}`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${address.key}` },
        signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      },
    );
  } catch (error) {
    throw new HonchoUnreachable("Honcho did not answer", { cause: error });
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new HonchoError(`Honcho answered ${response.status} to the key`, response.status);
  }
  const parsed = z
    .object({ key: z.string() })
    .safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) throw new HonchoError("Honcho's answer to the key did not parse", null);
  return parsed.data.key;
}

/**
 * Checks that `address` answers and its key opens `workspace` and no other; throws HonchoError with
 * status 401 or 403 for a key Novogent does not take. A key that says nothing of its scope, as Honcho's
 * hosted service may give, is tried on a workspace nobody has: only a scoped key is refused there.
 */
export async function checkWorkspaceKey(
  address: HonchoAddress,
  workspace: string,
  options: { timeoutMs?: number; fetch?: typeof fetch } = {},
): Promise<void> {
  const problem = keyScopeProblem(address.key, workspace);
  if (problem && problem !== "malformed")
    throw new HonchoError(`Not a workspace key for ${workspace}: ${problem}`, 403);
  await new Honcho(address, workspace, options).check();
  if (!problem) return;
  try {
    await new Honcho(address, `novogent-scope-${randomUUID()}`, options).check();
  } catch (error) {
    if (error instanceof HonchoError && (error.status === 401 || error.status === 403)) return;
    throw error;
  }
  throw new HonchoError(`The key opens more than ${workspace}`, 403);
}

export const conclusionSchema = z.object({
  id: z.string(),
  content: z.string(),
  observer_id: z.string(),
  observed_id: z.string(),
  session_id: z.string().nullish(),
  level: z.string(),
  created_at: z.string(),
});
export type Conclusion = z.infer<typeof conclusionSchema>;

const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), total: z.number(), page: z.number(), pages: z.number() });

const sessionSchema = z.object({
  id: z.string(),
  is_active: z.boolean().optional(),
  metadata: z.record(z.string(), z.unknown()).nullish(),
  created_at: z.string(),
});
export type HonchoSession = z.infer<typeof sessionSchema>;

const messageSchema = z.object({
  id: z.string(),
  content: z.string(),
  peer_id: z.string(),
  session_id: z.string().nullish(),
  created_at: z.string(),
});
export type HonchoMessage = z.infer<typeof messageSchema>;

const summariesSchema = z.object({
  short_summary: z.object({ content: z.string() }).loose().nullish(),
  long_summary: z.object({ content: z.string() }).loose().nullish(),
});

/** How a peer takes part in a session: whether Honcho learns about it, and about the others. */
export interface SessionPeerConfig {
  observe_me?: boolean;
  observe_others?: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
  pages: number;
}

/** How long one call may take: recall sits before a Bot's turn, so it must not hang. */
const DEFAULT_TIMEOUT_MS = 10_000;
/** A call that may be repeated waits this long before its second try, inside the same time limit. */
const AGAIN_MS = 250;

type Method = "GET" | "POST" | "PUT" | "DELETE";

export class Honcho {
  private readonly base: string;
  private readonly address: HonchoAddress;
  private readonly workspace: string;
  private readonly options: HonchoOptions;
  constructor(address: HonchoAddress, workspace: string, options: HonchoOptions = {}) {
    this.address = address;
    this.workspace = workspace;
    this.options = options;
    this.base = `${address.url.replace(/\/+$/, "")}/v3/workspaces/${encodeURIComponent(workspace)}`;
  }

  /** The same Honcho and workspace with another time limit per call. */
  within(timeoutMs: number): Honcho {
    return new Honcho(this.address, this.workspace, { ...this.options, timeoutMs });
  }

  /**
   * One call, tried a second time when the first left nothing behind: it never reached Honcho, or
   * `again` says that repeating it changes nothing.
   */
  private async call<T>(
    method: Method,
    path: string,
    body: unknown,
    schema: z.ZodType<T> | null,
    again = method === "GET",
  ): Promise<T> {
    const signal = AbortSignal.timeout(this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    const send = () => this.send(method, path, body, schema, again, signal);
    try {
      const answer = await send().catch(async (error: unknown) => {
        const passing =
          error instanceof HonchoUnreachable ||
          (again && error instanceof HonchoError && [502, 503, 504].includes(error.status ?? 0));
        if (!passing || error.unsure || signal.aborted) throw error;
        await wait(AGAIN_MS);
        return send();
      });
      this.options.pulse?.heard(true);
      return answer;
    } catch (error) {
      this.options.pulse?.heard(!isOutage(error));
      throw error;
    }
  }

  private async send<T>(
    method: Method,
    path: string,
    body: unknown,
    schema: z.ZodType<T> | null,
    again: boolean,
    signal: AbortSignal,
  ): Promise<T> {
    const run = this.options.fetch ?? fetch;
    let response: Response;
    try {
      response = await run(`${this.base}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${this.address.key}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
    } catch (error) {
      throw new HonchoUnreachable("Honcho did not answer", {
        cause: error,
        unsure: !again && !neverSent(error),
      });
    }
    if (!response.ok) {
      // Honcho's own detail can quote what was sent; only the status leaves this module.
      await response.body?.cancel().catch(() => {});
      // A proxy that lost Honcho's answer cannot say what became of the call.
      const lost = response.status === 502 || response.status === 504;
      throw new HonchoError(
        `Honcho answered ${response.status} to ${method}`,
        response.status,
        !again && lost,
      );
    }
    if (!schema) {
      await response.body?.cancel().catch(() => {});
      return undefined as T;
    }
    const parsed = schema.safeParse(await response.json().catch(() => undefined));
    if (!parsed.success)
      throw new HonchoError(`Honcho's answer to ${method} did not parse`, null, !again);
    return parsed.data;
  }

  /** Creates the workspace, or finds it. Also the check that the address and key work. */
  async ensureWorkspace(): Promise<void> {
    const url = this.base.slice(0, this.base.lastIndexOf("/"));
    const run = this.options.fetch ?? fetch;
    let response: Response;
    try {
      response = await run(url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.address.key}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ id: this.workspace }),
        signal: AbortSignal.timeout(this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      });
    } catch (error) {
      throw new HonchoUnreachable("Honcho did not answer", { cause: error });
    }
    await response.body?.cancel().catch(() => {});
    if (!response.ok)
      throw new HonchoError(`Honcho answered ${response.status} to the workspace`, response.status);
  }

  /** Checks that the workspace and key answer; throws HonchoError or HonchoUnreachable when not. */
  async check(): Promise<void> {
    await this.listPeers(1, 1);
  }

  /** A page of the workspace's peers. */
  async listPeers(page: number, size: number): Promise<Page<{ id: string }>> {
    return this.call(
      "POST",
      `/peers/list?page=${page}&size=${size}`,
      {},
      pageOf(z.object({ id: z.string() }).loose()),
      true,
    );
  }

  /** Creates a peer, or finds it; `configuration` applies to a new one. */
  async ensurePeer(id: string, configuration?: { observe_me?: boolean }): Promise<void> {
    const body = { id, ...(configuration ? { configuration } : {}) };
    await this.call("POST", "/peers", body, null, true);
  }

  /** Creates a session with these peers, or adds them; a peer already in it keeps its setup. */
  async ensureSession(id: string, peers: Record<string, SessionPeerConfig>): Promise<void> {
    await this.call("POST", "/sessions", { id, peers }, null, true);
  }

  /** The ids of the peers in a session. */
  async sessionPeers(session: string): Promise<string[]> {
    const ids: string[] = [];
    for (let page = 1; ; page++) {
      const found = await this.call(
        "GET",
        `/sessions/${encodeURIComponent(session)}/peers?page=${page}&size=100`,
        undefined,
        pageOf(z.object({ id: z.string() })),
      );
      ids.push(...found.items.map((peer) => peer.id));
      if (page >= found.pages) return ids;
    }
  }

  /**
   * Sets what a peer of a session observes. Adding a peer that is already in the session keeps its
   * stored setting, so turning observation back on takes this call.
   */
  async setSessionPeer(session: string, peer: string, config: SessionPeerConfig): Promise<void> {
    await this.call(
      "PUT",
      `/sessions/${encodeURIComponent(session)}/peers/${encodeURIComponent(peer)}/config`,
      config,
      null,
      true,
    );
  }

  async addMessages(
    session: string,
    messages: { peer_id: string; content: string; metadata?: Record<string, string> }[],
  ): Promise<void> {
    if (messages.length === 0) return;
    await this.call(
      "POST",
      `/sessions/${encodeURIComponent(session)}/messages`,
      { messages },
      null,
    );
  }

  async createConclusions(
    conclusions: {
      content: string;
      observer_id: string;
      observed_id: string;
      session_id?: string;
    }[],
  ): Promise<Conclusion[]> {
    return this.call("POST", "/conclusions", { conclusions }, z.array(conclusionSchema));
  }

  /** The conclusions nearest to `query` in meaning, within `distance` when given. */
  async queryConclusions(input: {
    query: string;
    topK: number;
    distance?: number;
    observer: string;
    observed: string;
  }): Promise<Conclusion[]> {
    return this.call(
      "POST",
      "/conclusions/query",
      {
        query: input.query,
        top_k: input.topK,
        ...(input.distance === undefined ? {} : { distance: input.distance }),
        filters: { observer_id: input.observer, observed_id: input.observed },
      },
      z.array(conclusionSchema),
      true,
    );
  }

  /** A page of conclusions, newest first, filtered by Honcho's filter object. */
  async listConclusions(
    filters: Record<string, unknown>,
    page: number,
    size: number,
  ): Promise<Page<Conclusion>> {
    return this.call(
      "POST",
      `/conclusions/list?page=${page}&size=${size}&reverse=true`,
      { filters },
      pageOf(conclusionSchema),
      true,
    );
  }

  /**
   * How many conclusions match Honcho's filter object: the list's `total`, read from a page of one,
   * since Honcho has no count call. A Honcho that caps its counts (`PAGINATION_COUNT_LIMIT`)
   * answers the cap plus one past it.
   */
  async countConclusions(filters: Record<string, unknown>): Promise<number> {
    return (await this.listConclusions(filters, 1, 1)).total;
  }

  /** One conclusion, or null when Honcho has none by that id. */
  async conclusion(id: string): Promise<Conclusion | null> {
    try {
      return await this.call(
        "GET",
        `/conclusions/${encodeURIComponent(id)}`,
        undefined,
        conclusionSchema,
      );
    } catch (error) {
      if (error instanceof HonchoError && error.status === 404) return null;
      throw error;
    }
  }

  async deleteConclusion(id: string): Promise<void> {
    await this.call("DELETE", `/conclusions/${encodeURIComponent(id)}`, undefined, null);
  }

  /** The peer card `peer` keeps about `target` (itself when omitted). */
  async card(peer: string, target?: string): Promise<string[]> {
    const query = target ? `?target=${encodeURIComponent(target)}` : "";
    const answer = await this.call(
      "GET",
      `/peers/${encodeURIComponent(peer)}/card${query}`,
      undefined,
      z.object({ peer_card: z.array(z.string()).nullish() }),
    );
    return answer.peer_card ?? [];
  }

  /** Asks Honcho's dialectic agent about what `peer` knows; a model call on Honcho's side. */
  async chat(
    peer: string,
    query: string,
    options: {
      target?: string;
      /** Reads the messages of this session alone, not of every session `peer` is in. */
      session?: string;
      reasoningLevel?: "minimal" | "low" | "medium";
    },
  ): Promise<string> {
    const answer = await this.call(
      "POST",
      `/peers/${encodeURIComponent(peer)}/chat`,
      {
        query,
        ...(options.target ? { target: options.target } : {}),
        ...(options.session ? { session_id: options.session } : {}),
        reasoning_level: options.reasoningLevel ?? "low",
      },
      z.object({ content: z.string().nullish() }),
    );
    return answer.content ?? "";
  }

  /** Sessions with activity, newest first. */
  async listSessions(page: number, size: number): Promise<Page<HonchoSession>> {
    return this.call(
      "POST",
      `/sessions/list?page=${page}&size=${size}&reverse=true`,
      { filters: {} },
      pageOf(sessionSchema),
      true,
    );
  }

  async sessionMessages(session: string, page: number, size: number): Promise<Page<HonchoMessage>> {
    return this.call(
      "POST",
      `/sessions/${encodeURIComponent(session)}/messages/list?page=${page}&size=${size}`,
      {},
      pageOf(messageSchema),
      true,
    );
  }

  async sessionSummary(session: string): Promise<string | null> {
    const answer = await this.call(
      "GET",
      `/sessions/${encodeURIComponent(session)}/summaries`,
      undefined,
      summariesSchema,
    );
    return answer.long_summary?.content ?? answer.short_summary?.content ?? null;
  }

  /** Asks Honcho to consolidate one memory now: merge, deduce, drop what is outdated, refresh its card. */
  async scheduleDream(observer: string, observed: string): Promise<void> {
    await this.call("POST", "/schedule_dream", { observer, observed, dream_type: "omni" }, null);
  }
}
