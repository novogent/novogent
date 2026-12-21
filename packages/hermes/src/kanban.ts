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

/** The whole board but its archived cards, as Hermes groups it. */
export async function readBoard(api: Pick<HermesApi, "request">): Promise<Board> {
  const { columns, assignees } = await api.request("GET", `${BASE}/board`, {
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

/** Every card on the board that is not archived, newest first. */
export async function listCards(api: Pick<HermesApi, "request">): Promise<KanbanCard[]> {
  const { columns } = await readBoard(api);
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
});
export type CardDetail = z.infer<typeof cardDetailSchema>;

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

/** A card blocked on a person, with the reason its worker gave and when (seconds). */
export interface BlockedCard {
  card: KanbanCard;
  reason: string | null;
  since: number | null;
}

/**
 * The cards blocked on a person, newest first, each with the reason from its latest block. Hermes
 * leaves every `blocked` card to a person whatever its kind; a dependency wait parks in `todo`.
 */
export async function blockedOnPerson(api: Pick<HermesApi, "request">): Promise<BlockedCard[]> {
  const cards = (await listCards(api)).filter((card) => card.status === "blocked");
  return Promise.all(
    cards.map(async (card) => {
      const { events } = await api.request("GET", cardPath(card.id), {
        schema: z.object({ events: z.array(eventSchema) }),
      });
      const block = events.filter((event) => event.kind === "blocked").at(-1);
      const reason = block?.payload?.reason;
      return {
        card,
        reason: typeof reason === "string" && reason.trim() ? reason.trim() : null,
        since: block?.created_at ?? card.created_at ?? null,
      };
    }),
  );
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
