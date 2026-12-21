import type { Database } from "@novogent/db";
import { HermesApiError, kanban, type HermesHub } from "@novogent/hermes";

import {
  BOARD_COLUMNS,
  cardStatusSchema,
  type Board,
  type BoardCard,
  type CardEvent,
  type CardStatus,
  type CardView,
} from "../schemas/board";
import { CompanyDesk } from "./desk";
import { ownersAt, profileName } from "./identity";

// The Board (ADR-024) is Hermes's Kanban board: Hermes keeps the cards, their history and who
// works on them, and its dispatcher hands a ready card to its Bot. This module reads and changes
// the board through Hermes and stores nothing.

const assigneeOf = (hub: HermesHub, botId: string | null) =>
  botId === null ? null : profileName(hub, botId);

/** A card the board no longer has. */
export class CardGone extends Error {
  override name = "CardGone";
}

/** Hermes refused the change from where the card stands (a parent not done, a running card). */
export class CardRefused extends Error {
  override name = "CardRefused";
}

const ms = (seconds: number | null | undefined) =>
  typeof seconds === "number" ? seconds * 1000 : null;

/** A status Hermes may add later lands in `todo`, as Hermes's own board buckets it. */
const statusOf = (value: string): CardStatus => cardStatusSchema.catch("todo").parse(value);

type OwnerAt = Awaited<ReturnType<typeof ownersAt>>;

function toCard(owner: OwnerAt, card: kanban.BoardCard, assignedAt?: number): BoardCard {
  return {
    id: card.id,
    title: card.title,
    status: statusOf(card.status),
    botId: card.assignee ? (owner(card.assignee, ms(assignedAt ?? card.created_at)) ?? null) : null,
    goalMode: card.goal_mode === true,
    commentCount: card.comment_count ?? 0,
    progress: card.progress ?? null,
    summary: card.latest_summary?.trim() || null,
    createdAt: ms(card.created_at),
    startedAt: ms(card.current_run_started_at ?? card.started_at),
    completedAt: ms(card.completed_at),
  };
}

/** Every column of the board with its cards. */
export async function readBoard(hub: HermesHub, currentOwner?: OwnerAt): Promise<Board> {
  const board = await kanban.readBoard(hub.api);
  const names = new Set<string>();
  for (const column of board.columns)
    for (const { assignee } of column.cards) if (assignee) names.add(assignee);
  const owner = currentOwner ?? (await ownersAt(hub, names));
  const byName = new Map(board.columns.map((column) => [column.name, column.cards]));
  return {
    columns: BOARD_COLUMNS.map((status) => ({
      status,
      cards: (byName.get(status) ?? []).map((card) => toCard(owner, card)),
    })),
  };
}

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Hermes's event kinds the card page names; the rest is Hermes's bookkeeping. */
function toEvent(owner: OwnerAt, event: kanban.CardDetail["events"][number]): CardEvent | null {
  const payload = event.payload ?? {};
  const at = event.created_at * 1000;
  const of = (kind: CardEvent["kind"], detail: string | null = null): CardEvent => ({
    id: event.id,
    kind,
    at,
    detail,
  });
  switch (event.kind) {
    case "created":
      return of("created");
    case "assigned": {
      const profile = text(payload.assignee);
      return of("assigned", profile ? (owner(profile, at) ?? null) : null);
    }
    case "promoted":
    case "promoted_manual":
      return of("ready");
    case "spawned":
      return of("started");
    case "status":
      return of("moved", text(payload.status));
    case "blocked":
      return of("blocked", text(payload.reason));
    case "unblocked":
      return of("unblocked");
    case "scheduled":
      return of("scheduled", text(payload.reason));
    case "review_requested":
      return of("review");
    case "completed":
      return of("completed");
    case "commented":
      return of("commented");
    case "edited":
      return of("edited");
    case "archived":
      return of("archived");
    case "reclaimed":
      return of("reclaimed");
    case "crashed":
    case "timed_out":
    case "gave_up":
      return of("failed");
    default:
      return null;
  }
}

/** One card with everything its page shows. */
export async function readCard(hub: HermesHub, id: string): Promise<CardView> {
  const detail = await kanban.readCardDetail(hub.api, id);
  if (!detail) throw new CardGone(id);
  const names = new Set<string>();
  if (detail.task.assignee) names.add(detail.task.assignee);
  let assignedAt: number | undefined;
  for (const event of detail.events) {
    if (event.kind !== "assigned") continue;
    const profile = text(event.payload?.assignee);
    if (!profile) continue;
    names.add(profile);
    if (profile === detail.task.assignee) assignedAt = Math.max(assignedAt ?? 0, event.created_at);
  }
  const owner = await ownersAt(hub, names);
  const parents = new Set(detail.links.parents);
  return {
    ...toCard(owner, detail.task, assignedAt),
    body: detail.task.body ?? "",
    result: detail.task.result?.trim() || null,
    comments: detail.comments.map((comment) => ({
      id: comment.id,
      author: comment.author,
      text: comment.body,
      at: comment.created_at * 1000,
    })),
    history: detail.events.map((event) => toEvent(owner, event)).filter((event) => event !== null),
    links: detail.link_tasks.map((link) => ({
      id: link.id,
      title: link.title,
      status: link.status,
      relation: parents.has(link.id) ? "waitsOn" : "splitInto",
    })),
  };
}

/** Runs a board write, turning Hermes's refusals into the errors the router names. */
async function write<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 404) throw new CardGone("");
    if (error instanceof HermesApiError && (error.status === 409 || error.status === 400)) {
      throw new CardRefused(error.message);
    }
    throw error;
  }
}

/** Nudges the dispatcher; a card it misses now still starts on its next tick. */
const nudge = (hub: HermesHub) => kanban.dispatchNow(hub.api).catch(() => {});

/** Opens a card; one for a Bot is ready at once and the dispatcher is nudged to start it. */
export async function createCard(
  hub: HermesHub,
  input: { title: string; body: string; botId: string | null; goalMode: boolean },
): Promise<CardView> {
  const card = await kanban.createCard(hub.api, {
    title: input.title,
    body: input.body,
    assignee: assigneeOf(hub, input.botId),
    goalMode: input.goalMode,
  });
  if (card.status === "ready") await nudge(hub);
  return readCard(hub, card.id);
}

/**
 * The column Hermes must see a card in before it takes a move there: it parks (`scheduled`) only
 * an open card and completes (`done`) only one that is up next, running, blocked or in review.
 */
function stepBefore(from: string, to: string): string | null {
  if (to === "scheduled" && ["archived", "done", "triage"].includes(from)) return "todo";
  if (to === "done" && ["archived", "todo", "triage", "scheduled"].includes(from)) return "ready";
  return null;
}

/**
 * Moves a card as a person does on the board; a card moved to `ready` starts at once. A card the
 * person marks done keeps what its Bot reported unless the person writes what came of it, and
 * Hermes records the person in the closing summary. Hermes still refuses a card whose parents are
 * open.
 */
export async function moveCard(
  hub: HermesHub,
  input: { id: string; to: string; reason?: string },
  person: string,
): Promise<CardView> {
  const before = await readCard(hub, input.id);
  const step = stepBefore(before.status, input.to);
  if (step) await write(() => kanban.updateCard(hub.api, input.id, { status: step }));
  const reason = input.reason?.trim() || undefined;
  await write(() =>
    kanban.updateCard(hub.api, input.id, {
      status: input.to,
      ...((input.to === "blocked" || input.to === "scheduled") && reason
        ? { blockReason: reason }
        : {}),
      ...(input.to === "done"
        ? {
            result: reason ?? before.result,
            summary: `Marked done on the board by ${person}.`,
          }
        : {}),
    }),
  );
  const card = await readCard(hub, input.id);
  if (card.status === "ready") await nudge(hub);
  return card;
}

/** Gives a card to another Bot, or to nobody. */
export async function assignCard(
  hub: HermesHub,
  input: { id: string; botId: string | null },
): Promise<CardView> {
  await write(() =>
    kanban.updateCard(hub.api, input.id, { assignee: assigneeOf(hub, input.botId) }),
  );
  const card = await readCard(hub, input.id);
  if (card.status === "ready") await nudge(hub);
  return card;
}

/** Comments in the person's name; the card's Bot reads comments when it next works on it. */
export async function commentCard(
  hub: HermesHub,
  input: { id: string; text: string },
  author: string,
): Promise<CardView> {
  await write(() => kanban.comment(hub.api, input.id, input.text, author));
  return readCard(hub, input.id);
}

/** Changes what a card is called or what it asks for. */
export async function editCard(
  hub: HermesHub,
  input: { id: string; title?: string; body?: string },
): Promise<CardView> {
  await write(() => kanban.updateCard(hub.api, input.id, { title: input.title, body: input.body }));
  return readCard(hub, input.id);
}

/**
 * Tells open screens when the board changes. While anyone listens it follows Hermes's board event
 * socket, one per server however many screens are open, and lets it go when the last one leaves.
 */
export class BoardDesk extends CompanyDesk {
  private stop: (() => void) | null = null;
  private listening = 0;

  constructor(private readonly hermes: () => Promise<HermesHub>) {
    super();
  }

  override subscribe(listener: () => void): () => void {
    const release = super.subscribe(listener);
    this.listening += 1;
    if (this.listening === 1) this.follow();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      release();
      this.listening -= 1;
      if (this.listening === 0) {
        this.stop?.();
        this.stop = null;
      }
    };
  }

  private follow(): void {
    let stopped = false;
    let unfollow: (() => void) | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const start = () => {
      this.hermes().then(
        (hub) => {
          if (!stopped) unfollow = kanban.followBoard(hub.api, () => this.changed());
        },
        () => {
          // No Hermes yet: the screens show the board as unreachable until it comes back.
          if (stopped) return;
          retry = setTimeout(start, 5_000);
          retry.unref?.();
        },
      );
    };
    this.stop = () => {
      stopped = true;
      if (retry) clearTimeout(retry);
      unfollow?.();
    };
    start();
  }
}

const desks = new WeakMap<Database, BoardDesk>();

/** The server's one board desk, keyed like every company desk by the server's database. */
export function boardDesk(db: Database, hermes: () => Promise<HermesHub>): BoardDesk {
  let desk = desks.get(db);
  if (!desk) {
    desk = new BoardDesk(hermes);
    desks.set(db, desk);
  }
  return desk;
}
