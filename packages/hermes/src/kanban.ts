import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import { assertProfileName } from "./profile-name";

// Hermes's Kanban board, read and written through the Kanban plugin's REST routes on the API host
// (`plugins/kanban/dashboard/plugin_api.py`); the gateway serves no Kanban method. One board per
// Hermes root is shared by every profile, so a card names its assignee profile.

const BASE = "/api/plugins/kanban";

/** A card as the routes return it, with the fields the company layer reads. */
export const cardSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string().nullish(),
  assignee: z.string().nullish(),
  status: z.string(),
  goal_mode: z.boolean().nullish(),
  block_kind: z.string().nullish(),
  project_id: z.string().nullish(),
  idempotency_key: z.string().nullish(),
  scheduled_until: z.number().nullish(),
  created_at: z.number().nullish(),
  /** How often it was blocked again for the same cause; at Hermes's limit it goes to `triage`. */
  block_recurrences: z.number().nullish(),
  /** The session a Bot made it in; none for a card made on the board. */
  session_id: z.string().nullish(),
  /** What its last attempt failed on, until someone sends the card back or gives it away. */
  last_failure_error: z.string().nullish(),
});
export type KanbanCard = z.infer<typeof cardSchema>;

const cardAnswer = z.object({ task: cardSchema.nullable() });

const cardPath = (id: string) => `${BASE}/tasks/${encodeURIComponent(id)}`;

/** Hermes's card ids are short words; anything else never reaches a route. */
export const CARD_ID = /^[\w-]{1,128}$/;

/** One card, or null when the board has none by that id. */
export async function readCard(
  api: Pick<HermesApi, "request">,
  id: string,
): Promise<KanbanCard | null> {
  if (!CARD_ID.test(id)) return null;
  const { task } = await api
    .request("GET", cardPath(id), { schema: cardAnswer })
    .catch((error: unknown) => {
      if (error instanceof HermesApiError && error.status === 404) return { task: null };
      throw error;
    });
  return task;
}

/** Adds a comment under `author`; the card's worker reads comments when it wakes. */
export async function comment(
  api: Pick<HermesApi, "request">,
  id: string,
  body: string,
  author: string,
): Promise<void> {
  await api.request("POST", `${cardPath(id)}/comments`, {
    body: { body, author },
    schema: z.object({ ok: z.boolean() }),
  });
}

/**
 * Parks a card in `scheduled`, with the reason its board shows: no worker takes it and its claim is
 * released until `makeReady`. Unlike `blocked`, a second park after a release is not counted as a
 * block loop, which Hermes routes to triage, where its dispatcher may decompose the card.
 */
export async function schedule(
  api: Pick<HermesApi, "request">,
  id: string,
  reason: string,
): Promise<KanbanCard | null> {
  const { task } = await api.request("PATCH", cardPath(id), {
    body: { status: "scheduled", block_reason: reason },
    schema: cardAnswer,
  });
  return task;
}

const UNTIL = /\s*SCHEDULED_UNTIL\s*[=:]\s*[\dT:.+Z-]+/g;

/**
 * The reason of a park that ends by itself at `until` (ms). Hermes's route takes no date of its
 * own, only this marker in the reason, which arms the timer its dispatcher wakes the card by.
 */
export const untilReason = (until: number, reason = ""): string =>
  `${reason} SCHEDULED_UNTIL=${new Date(until).toISOString()}`.trim();

/** A park's reason as a person reads it, without the marker that carries its date. */
export const withoutUntil = (reason: string): string => reason.replace(UNTIL, "").trim();

/** What came of making one card wait for another; a card a Bot works on now cannot start waiting. */
export const LINK_ANSWERS = ["linked", "cycle", "running"] as const;
export type LinkAnswer = (typeof LINK_ANSWERS)[number];

/** Makes `id` wait until `waitsOn` is done. Refused for two cards that would wait for each other. */
export async function linkCards(
  api: Pick<HermesApi, "request">,
  id: string,
  waitsOn: string,
): Promise<LinkAnswer> {
  try {
    await api.request("POST", `${BASE}/links`, {
      body: { parent_id: waitsOn, child_id: id },
      schema: z.object({ ok: z.literal(true) }),
    });
    return "linked";
  } catch (error) {
    // The route gives every refusal the same status and no code, so its sentence tells them apart.
    if (error instanceof HermesApiError && error.status === 400) {
      if (/would create a cycle|cannot depend on itself/.test(error.reason)) return "cycle";
      if (/already running/.test(error.reason)) return "running";
    }
    throw error;
  }
}

/** Lets `id` go on without `waitsOn`; false when it did not wait for it. */
export async function unlinkCards(
  api: Pick<HermesApi, "request">,
  id: string,
  waitsOn: string,
): Promise<boolean> {
  const { ok } = await api.request("DELETE", `${BASE}/links`, {
    query: { parent_id: waitsOn, child_id: id },
    schema: z.object({ ok: z.boolean() }),
  });
  return ok;
}

/** The most bytes Hermes keeps as one file of a card (`KANBAN_ATTACHMENT_MAX_BYTES`). */
export const CARD_FILE_BYTES = 25 * 1024 * 1024;

export const cardFileSchema = z.object({
  id: z.number().int(),
  filename: z.string(),
  content_type: z.string().nullish(),
  size: z.number().int(),
  uploaded_by: z.string().nullish(),
  created_at: z.number().nullish(),
});
export type CardFile = z.infer<typeof cardFileSchema>;

/** Keeps a file with the card, where the Bot that works on it finds it. */
export async function attachFile(
  api: Pick<HermesApi, "fetch">,
  id: string,
  file: { name: string; type: string; bytes: Uint8Array<ArrayBuffer>; author: string },
): Promise<CardFile> {
  const form = new FormData();
  form.append("uploaded_by", file.author);
  form.append("file", new Blob([file.bytes], { type: file.type }), file.name);
  const response = await api.fetch("POST", `${cardPath(id)}/attachments`, {
    body: form,
    timeoutMs: 60_000,
  });
  return z.object({ attachment: cardFileSchema }).parse(await response.json()).attachment;
}

/** The bytes of a card's file. Hermes finds it by its number alone, so ask only for one the card lists. */
export async function readFile(
  api: Pick<HermesApi, "fetch">,
  fileId: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const response = await api.fetch("GET", `${BASE}/attachments/${fileId}`, { timeoutMs: 60_000 });
  return new Uint8Array(await response.arrayBuffer());
}

/** Takes a file off its card and deletes it. */
export async function removeFile(api: Pick<HermesApi, "request">, fileId: number): Promise<void> {
  await api.request("DELETE", `${BASE}/attachments/${fileId}`, {
    schema: z.object({ ok: z.literal(true) }),
  });
}

/**
 * Ends the worker running a card (Hermes's reclaim: the worker is terminated and the card goes back
 * to `ready`, its run's progress lost). False when the card has no run to end.
 */
export async function reclaim(
  api: Pick<HermesApi, "request">,
  id: string,
  reason: string,
): Promise<boolean> {
  try {
    await api.request("POST", `${cardPath(id)}/reclaim`, { body: { reason }, schema: z.unknown() });
    return true;
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 409) return false;
    throw error;
  }
}

/**
 * Releases a parked card through Hermes's unblock: to `ready`, so the dispatcher wakes its assignee
 * on its next pass, or to `todo` while a parent card is still open.
 */
export async function makeReady(
  api: Pick<HermesApi, "request">,
  id: string,
): Promise<KanbanCard | null> {
  const { task } = await api.request("PATCH", cardPath(id), {
    body: { status: "ready" },
    schema: cardAnswer,
  });
  return task;
}

/**
 * Parks a card wherever it stands, for good: a running worker is ended, and a card that would wake
 * by its own timer or that waits for a reviewer passes through `todo`, from where Hermes takes it.
 */
export async function park(
  api: Pick<HermesApi, "request">,
  id: string,
  reason: string,
): Promise<void> {
  const card = await readCard(api, id);
  if (!card || (card.status === "scheduled" && !card.scheduled_until)) return;
  if (card.status === "running") await reclaim(api, id, reason);
  if (card.status === "review" || card.status === "scheduled")
    await updateCard(api, id, { status: "todo" });
  await schedule(api, id, reason);
}

/**
 * Ends what Hermes tells the chats that follow a card. Hermes's routes only read who follows one,
 * so Novogent's plugin serves this.
 */
export async function unfollow(api: Pick<HermesApi, "request">, id: string): Promise<void> {
  await api.request("POST", `/api/plugins/novogent/cards/${encodeURIComponent(id)}/unfollow`, {
    schema: z.object({ ended: z.number() }),
  });
}

/** Keeps Hermes from splitting unsorted cards itself and giving the parts to Bots it picks. */
export async function keepWhole(api: Pick<HermesApi, "request">): Promise<void> {
  const { kanban } = await api.request("GET", "/api/config", {
    schema: z.object({ kanban: z.object({ auto_decompose: z.unknown() }).partial().nullish() }),
  });
  if (kanban?.auto_decompose === false) return;
  await api.request("PUT", "/api/config", {
    body: { config: { kanban: { auto_decompose: false } } },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/**
 * Creates a card for `assignee`. Goal mode keeps the worker on it, turn after turn, until a judge
 * finds the goal met; the body is the context the worker reads first.
 */
export async function createCard(
  api: Pick<HermesApi, "request">,
  card: {
    title: string;
    body: string;
    /** The Bot's profile; null leaves the card on nobody, in `todo`. */
    assignee: string | null;
    goalMode: boolean;
    priority?: number;
    /** The cards of this board it waits for before a Bot starts it. */
    parents?: readonly string[];
    /** A retry can recover a non-archived card already created on this board. */
    idempotencyKey?: string;
  },
): Promise<KanbanCard> {
  if (card.assignee !== null) assertProfileName(card.assignee);
  const { task } = await api.request("POST", `${BASE}/tasks`, {
    body: {
      title: card.title,
      body: card.body,
      ...(card.assignee === null ? {} : { assignee: card.assignee }),
      goal_mode: card.goalMode,
      ...(card.priority === undefined ? {} : { priority: card.priority }),
      ...(card.parents?.length ? { parents: card.parents } : {}),
      ...(card.idempotencyKey === undefined ? {} : { idempotency_key: card.idempotencyKey }),
    },
    schema: cardAnswer,
  });
  if (!task) throw new Error("Hermes created no card");
  return task;
}

/** A card as the board lists it, with the rollups Hermes adds per card. */
export const boardCardSchema = cardSchema.extend({
  priority: z.number().nullish(),
  started_at: z.number().nullish(),
  completed_at: z.number().nullish(),
  /** When the current attempt started; `started_at` is the first attempt's. */
  current_run_started_at: z.number().nullish(),
  /** The newest summary a worker handed off, cut to 200 characters on the board. */
  latest_summary: z.string().nullish(),
  result: z.string().nullish(),
  comment_count: z.number().nullish(),
  /** Child cards done out of all, for a card split into others. */
  progress: z.object({ done: z.number(), total: z.number() }).nullish(),
});
export type BoardCard = z.infer<typeof boardCardSchema>;

/** The board's columns in Hermes's workflow order, each with its cards in dispatch order. */
export interface Board {
  columns: { name: string; cards: BoardCard[] }[];
  /** Every profile that holds a card or could take one. */
  assignees: string[];
}

/** The whole board as Hermes groups it; its archived cards only when asked for. */
export async function readBoard(
  api: Pick<HermesApi, "request">,
  { archived = false }: { archived?: boolean } = {},
): Promise<Board> {
  const { columns, assignees } = await api.request("GET", `${BASE}/board`, {
    ...(archived ? { query: { include_archived: true } } : {}),
    schema: z.object({
      columns: z.array(z.object({ name: z.string(), tasks: z.array(boardCardSchema) })),
      assignees: z.array(z.string()).nullish(),
    }),
  });
  return {
    columns: columns.map((column) => ({ name: column.name, cards: column.tasks })),
    assignees: assignees ?? [],
  };
}

/** Every card on the board, newest first; the archived ones only when asked for. */
export async function listCards(
  api: Pick<HermesApi, "request">,
  options?: { archived?: boolean },
): Promise<KanbanCard[]> {
  const { columns } = await readBoard(api, options);
  return columns
    .flatMap((column) => column.cards)
    .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
}

const commentSchema = z.object({
  id: z.number(),
  author: z.string(),
  body: z.string(),
  created_at: z.number(),
});

const historySchema = z.object({
  id: z.number(),
  kind: z.string(),
  payload: z.record(z.string(), z.unknown()).nullish(),
  created_at: z.number(),
});

export const cardDetailSchema = z.object({
  task: boardCardSchema,
  comments: z.array(commentSchema),
  events: z.array(historySchema),
  links: z.object({ parents: z.array(z.string()), children: z.array(z.string()) }),
  link_tasks: z.array(z.object({ id: z.string(), title: z.string(), status: z.string() })),
  attachments: z.array(cardFileSchema).default([]),
  /** Every time a Bot worked on it, in seconds; a run still going has no end. */
  runs: z
    .array(
      z.object({
        started_at: z.number(),
        ended_at: z.number().nullish(),
        /** How it ended, in Hermes's words, and what its Bot handed over with it. */
        outcome: z.string().nullish(),
        summary: z.string().nullish(),
      }),
    )
    .optional(),
});
export type CardDetail = z.infer<typeof cardDetailSchema>;

/** When the newest attempt began, if it is or was a review of the card's work (seconds); else null. */
export function lastReview({ events }: Pick<CardDetail, "events">): number | null {
  const claimed = events.findLast(({ kind }) => kind === "claimed");
  return claimed?.payload?.source_status === "review" ? claimed.created_at : null;
}

/** When the attempt under way began, if it is a review of the card's work (seconds); else null. */
export const reviewSince = ({ task, events }: Pick<CardDetail, "task" | "events">): number | null =>
  task.status === "running" ? lastReview({ events }) : null;

/** The profile whose work was last handed to another one's review; null when none ever was. */
export function reviewedWork({ events }: Pick<CardDetail, "events">): string | null {
  const asked = events.findLast(({ kind }) => kind === "review_requested")?.payload;
  // Hermes names no reviewer when a profile looks at its own work again.
  if (!asked?.reviewer || asked.reviewer === asked.implementer) return null;
  return typeof asked.implementer === "string" ? asked.implementer : null;
}

/** What the Bot that did the work wrote when it last handed it to a review; null when it never did. */
export const handedToReview = ({ runs }: Pick<CardDetail, "runs">): string | null =>
  runs
    ?.filter(({ outcome }) => outcome === "review_requested")
    .sort((a, b) => a.started_at - b.started_at)
    .at(-1)
    ?.summary?.trim() || null;

/** A card with its comments, its event history and the cards it waits on or splits into. */
export async function readCardDetail(
  api: Pick<HermesApi, "request">,
  id: string,
): Promise<CardDetail | null> {
  if (!CARD_ID.test(id)) return null;
  return api.request("GET", cardPath(id), { schema: cardDetailSchema }).catch((error: unknown) => {
    if (error instanceof HermesApiError && error.status === 404) return null;
    throw error;
  });
}

/**
 * Changes a card the way a person on the board does. A `status` goes through Hermes's own verbs
 * (`done` completes with `result` and `summary`, `blocked` and `scheduled` take `blockReason`,
 * `ready` unblocks, `archived` archives), and Hermes refuses `running`, which only its dispatcher
 * sets. A null `assignee` takes the card off its Bot. Hermes answers 409 when the move is not
 * valid from where the card stands, and 400 for a completion with neither result nor summary.
 */
export async function updateCard(
  api: Pick<HermesApi, "request">,
  id: string,
  patch: {
    status?: string;
    assignee?: string | null;
    title?: string;
    body?: string;
    priority?: number;
    blockReason?: string;
    result?: string | null;
    summary?: string;
  },
): Promise<KanbanCard | null> {
  if (patch.assignee) assertProfileName(patch.assignee);
  const { task } = await api.request("PATCH", cardPath(id), {
    body: {
      ...(patch.status === undefined ? {} : { status: patch.status }),
      ...(patch.assignee === undefined ? {} : { assignee: patch.assignee ?? "" }),
      ...(patch.title === undefined ? {} : { title: patch.title }),
      ...(patch.body === undefined ? {} : { body: patch.body }),
      ...(patch.priority === undefined ? {} : { priority: patch.priority }),
      ...(patch.blockReason === undefined ? {} : { block_reason: patch.blockReason }),
      ...(patch.result === undefined ? {} : { result: patch.result }),
      ...(patch.summary === undefined ? {} : { summary: patch.summary }),
    },
    schema: cardAnswer,
  });
  return task;
}

/**
 * Asks Hermes's dispatcher to hand ready cards to their Bots now instead of on its next tick
 * (a minute by default).
 */
export async function dispatchNow(api: Pick<HermesApi, "request">): Promise<void> {
  await api.request("POST", `${BASE}/dispatch`, { schema: z.unknown() });
}

/** One row of the board's append-only event log, as the live socket sends it. */
const boardEventSchema = z.object({ task_id: z.string(), kind: z.string() });
const eventBatchSchema = z.object({ events: z.array(boardEventSchema), cursor: z.number() });

/**
 * Follows the board's event log through Hermes's own socket (`/events`), calling `onEvents` with
 * the ids of the cards each batch touched. The socket reopens after a drop, from the last cursor it
 * saw, until the returned stop is called.
 */
export function followBoard(
  api: Pick<HermesApi, "socket">,
  onEvents: (cardIds: string[]) => void,
  options: { retryMs?: number; log?: (line: string) => void } = {},
): () => void {
  let stopped = false;
  let cursor: number | null = null;
  let openedBefore = false;
  let socket: Awaited<ReturnType<HermesApi["socket"]>> | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  const again = () => {
    if (stopped || retry) return;
    retry = setTimeout(() => {
      retry = null;
      void open();
    }, options.retryMs ?? 3_000);
    retry.unref?.();
  };
  const open = async () => {
    try {
      const opened = await api.socket(
        `${BASE}/events`,
        cursor === null ? {} : { since: String(cursor) },
      );
      if (stopped) {
        opened.close();
        return;
      }
      socket = opened;
      // Without a cursor the socket starts at the board's newest event, so a board that moved
      // while it was down is read again by whoever listens.
      if (openedBefore && cursor === null) onEvents([]);
      openedBefore = true;
      opened.on("message", (data) => {
        const batch = eventBatchSchema.safeParse(JSON.parse(String(data)));
        if (!batch.success) return;
        cursor = batch.data.cursor;
        onEvents([...new Set(batch.data.events.map((event) => event.task_id))]);
      });
      opened.once("close", () => {
        socket = null;
        again();
      });
    } catch (error) {
      options.log?.(`kanban: the board's event socket did not open (${String(error)})`);
      again();
    }
  };
  void open();
  return () => {
    stopped = true;
    if (retry) clearTimeout(retry);
    socket?.close();
  };
}

const eventSchema = z.object({
  kind: z.string(),
  payload: z.record(z.string(), z.unknown()).nullish(),
  created_at: z.number().nullish(),
});

/**
 * Why a card stands still until a person acts: its Bot `asked`, it was blocked again and again for
 * the same cause (`loop`), or its attempts `failed` and Hermes starts no other.
 */
export const STUCK = ["asked", "loop", "failed"] as const;
export type Stuck = (typeof STUCK)[number];

export interface PersonWait {
  stuck: Stuck;
  /** What the Bot needs in its words, or what the last attempt failed on. */
  reason: string | null;
  /** When it stopped (seconds). */
  since: number | null;
}

/** A card that starts only once another one is done, directly or through cards in between. */
export interface LaterCard {
  id: string;
  title: string;
  assignee: string | null;
  createdAt: number | null;
}

/** A card waiting on a person, with why and since when. */
export interface BlockedCard extends PersonWait {
  card: KanbanCard;
  /** The open cards that wait for it; null when its links could not be read. */
  later: LaterCard[] | null;
}

const words = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

const STOPS: Readonly<Record<string, Stuck>> = {
  blocked: "asked",
  block_loop_detected: "loop",
  gave_up: "failed",
};

/** Whether the card's events have to be read to tell if it waits on a person. */
const mayWait = (card: KanbanCard): boolean =>
  card.status === "blocked" ||
  (card.status === "triage" && (card.block_recurrences ?? 0) > 1) ||
  (card.status === "ready" && !!card.last_failure_error);

/**
 * What the card waits on a person for, from its events, oldest first; null for one that moves on by
 * itself. Hermes leaves every `blocked` card to a person, sends one blocked again for the same cause
 * to `triage` (a card there for any other reason is only unsorted), and holds a card whose attempt
 * failed on a sign-in or a limit in `ready` (`blocker_auth`) until someone releases it.
 */
export function waitsOnPerson(
  card: KanbanCard,
  events: readonly z.infer<typeof eventSchema>[],
): PersonWait | null {
  if (!mayWait(card)) return null;
  if (card.status === "ready") {
    const held = events.findLast((event) => event.kind === "respawn_guarded");
    if (held?.payload?.reason !== "blocker_auth") return null;
    const failed = events.findLast((event) => words(event.payload?.error) !== null);
    return {
      stuck: "failed",
      reason: words(card.last_failure_error),
      since: failed?.created_at ?? held.created_at ?? null,
    };
  }
  const stop = events.findLast((event) => STOPS[event.kind] !== undefined);
  const stuck = (stop && STOPS[stop.kind]) ?? "asked";
  if (card.status === "triage" && stuck !== "loop") return null;
  return {
    stuck,
    reason: words(stop?.payload?.[stuck === "failed" ? "error" : "reason"]),
    since: stop?.created_at ?? card.created_at ?? null,
  };
}

const linkedSchema = z.object({
  task: cardSchema.nullable(),
  links: z.object({ children: z.array(z.string()) }),
});
type Linked = z.infer<typeof linkedSchema>;

const OVER: ReadonlySet<string> = new Set(["done", "archived"]);

/** The open cards after `first`, each once however the links meet again. */
async function laterCards(
  read: (id: string) => Promise<Linked>,
  { id, children }: { id: string; children: readonly string[] },
): Promise<LaterCard[]> {
  const seen = new Set([id]);
  const later: LaterCard[] = [];
  let wave = [...children];
  while (wave.length > 0) {
    const fresh = [...new Set(wave)].filter((each) => !seen.has(each));
    for (const each of fresh) seen.add(each);
    const found = (await Promise.all(fresh.map(read))).filter(
      ({ task }) => task && !OVER.has(task.status),
    );
    for (const { task } of found)
      if (task)
        later.push({
          id: task.id,
          title: task.title,
          assignee: task.assignee ?? null,
          createdAt: task.created_at ?? null,
        });
    wave = found.flatMap(({ links }) => links.children);
  }
  return later;
}

/** The cards waiting on a person (`waitsOnPerson`), newest first, with the work that waits for each. */
export async function blockedOnPerson(api: Pick<HermesApi, "request">): Promise<BlockedCard[]> {
  const cards = (await listCards(api)).filter(mayWait);
  const linked = new Map<string, Promise<Linked>>();
  // Two blocked cards often lead to the same later ones.
  const readLinked = (id: string) => {
    const reading = linked.get(id) ?? api.request("GET", cardPath(id), { schema: linkedSchema });
    linked.set(id, reading);
    return reading;
  };
  const read = await Promise.all(
    cards.map(async (card) => {
      const { events, links } = await api.request("GET", cardPath(card.id), {
        schema: linkedSchema.pick({ links: true }).extend({ events: z.array(eventSchema) }),
      });
      const wait = waitsOnPerson(card, events);
      if (!wait) return [];
      const later = await laterCards(readLinked, { id: card.id, children: links.children }).catch(
        () => null,
      );
      return [{ card, ...wait, later }];
    }),
  );
  return read.flat();
}

/** The cards this one was split into; Hermes makes it wait for each of them. */
export function partsOf({ events }: Pick<CardDetail, "events">): ReadonlySet<string> {
  const ids = events
    .filter(({ kind }) => kind === "decomposed")
    .flatMap(({ payload }) => (Array.isArray(payload?.child_ids) ? payload.child_ids : []));
  return new Set(ids.filter((id): id is string => typeof id === "string"));
}

export const workerSchema = z.object({
  task_id: z.string(),
  task_title: z.string().nullish(),
  task_assignee: z.string().nullish(),
  profile: z.string().nullish(),
  started_at: z.number().nullish(),
});
export type KanbanWorker = z.infer<typeof workerSchema>;

/** The workers running a card right now. */
export async function activeWorkers(api: Pick<HermesApi, "request">): Promise<KanbanWorker[]> {
  const { workers } = await api.request("GET", `${BASE}/workers/active`, {
    schema: z.object({ workers: z.array(workerSchema) }),
  });
  return workers;
}
