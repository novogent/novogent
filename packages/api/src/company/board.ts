import type { Database } from "@novogent/db";
import { kanban, type HermesHub } from "@novogent/hermes";

import {
  BOARD_COLUMNS,
  cardStatusSchema,
  type Board,
  type BoardCard,
  type CardEvent,
  type CardHold,
  type CardPriority,
  type CardStatus,
  type CardView,
} from "../schemas/board";
import { CompanyDesk } from "./desk";
import { splitBody } from "./done-when";
import { ownersAt } from "./identity";
import { companyHomes, type CompanySource } from "./installations";

// The per-home roster reads the native board. Company routes combine these projections.

/** A card the board no longer has. */
export class CardGone extends Error {
  override name = "CardGone";
}

/** Hermes refused the change from where the card stands (a parent not done, a running card). */
export class CardRefused extends Error {
  override name = "CardRefused";
}

/** Why one card cannot be made to wait for another. */
export class LinkRefused extends Error {
  override name = "LinkRefused";
  constructor(
    /** They would wait for each other, a Bot works on it already, or they lie on two computers. */
    readonly reason: "cycle" | "running" | "elsewhere",
  ) {
    super(reason);
  }
}

/** Why the check of a card cannot be set or changed so. */
export class CheckRefused extends Error {
  override name = "CheckRefused";
  constructor(
    /**
     * The Bot would check its own work, it is on another computer, no line says what done means, or
     * the change comes from the Bot whose work is checked.
     */
    readonly reason: "self" | "elsewhere" | "lines" | "own",
  ) {
    super(reason);
  }
}

const ms = (seconds: number | null | undefined) =>
  typeof seconds === "number" ? seconds * 1000 : null;

/** A status Hermes may add later lands in `todo`, as Hermes's own board buckets it. */
const statusOf = (value: string): CardStatus => cardStatusSchema.catch("todo").parse(value);

type OwnerAt = Awaited<ReturnType<typeof ownersAt>>;

/** The numbers a person's choice writes. Bots write any number, so its sign alone is read back. */
export const PRIORITY: Readonly<Record<CardPriority, number>> = { high: 10, normal: 0, low: -10 };

const priorityOf = (value: number | null | undefined): CardPriority =>
  !value ? "normal" : value > 0 ? "high" : "low";

export function toCard(owner: OwnerAt, card: kanban.BoardCard, assignedAt?: number): BoardCard {
  return {
    id: card.id,
    title: card.title,
    status: statusOf(card.status),
    botId: card.assignee ? (owner(card.assignee, ms(assignedAt ?? card.created_at)) ?? null) : null,
    goalMode: card.goal_mode === true,
    priority: priorityOf(card.priority),
    // Hermes leaves the date of an earlier park on a card that was moved on by hand.
    until: card.status === "scheduled" ? ms(card.scheduled_until) : null,
    commentCount: card.comment_count ?? 0,
    progress: card.progress ?? null,
    // Parking a card leaves its reason here, with the marker that carries the date.
    summary: kanban.withoutUntil(card.latest_summary ?? "") || null,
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
    offline: [],
    columns: BOARD_COLUMNS.map((status) => ({
      status,
      cards: (byName.get(status) ?? []).map((card) => toCard(owner, card)),
    })),
  };
}

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Why Hermes's dispatcher leaves a card where it is for now (`check_respawn_guard`). */
const HELD: Readonly<Record<string, CardHold>> = {
  blocker_auth: "account",
  rate_limit_cooldown: "limit",
  infrastructure_cooldown: "machine",
  recent_success: "justDone",
  active_pr: "openChange",
};

/** Hermes writes a hold again on every pass; the history keeps the first of each run of them. */
const oncePerHold = (events: CardEvent[]): CardEvent[] =>
  events.filter((event, index) => {
    const before = events[index - 1];
    return !(event.kind === "held" && before?.kind === "held" && before.detail === event.detail);
  });

/** What Hermes writes on a waiting card by itself, pass after pass. */
const IDLE: ReadonlySet<string> = new Set(["respawn_guarded", "skipped_nonspawnable"]);

/** When something last happened to a card that was more than Hermes passing by (ms). */
export const touchedAt = ({ task, events, comments }: kanban.CardDetail): number =>
  Math.max(
    task.created_at ?? 0,
    ...events.filter(({ kind }) => !IDLE.has(kind)).map(({ created_at }) => created_at),
    ...comments.map(({ created_at }) => created_at),
  ) * 1000;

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
    case "block_loop_detected":
      return of("blocked", text(payload.reason));
    case "dependency_wait":
      return of("waits", text(payload.reason));
    case "respawn_guarded":
      return of("held", HELD[String(payload.reason)] ?? null);
    case "skipped_nonspawnable":
      return of("held", "noBot");
    case "unblocked":
      return of("unblocked");
    case "scheduled": {
      const until = payload.scheduled_until;
      return {
        ...of("scheduled", text(kanban.withoutUntil(text(payload.reason) ?? ""))),
        ...(typeof until === "number" ? { until: until * 1000 } : {}),
      };
    }
    case "review_requested":
      return of("review");
    case "changes_requested":
      return of("sentBack", text(payload.reason));
    case "descendant_invalidated":
      return of("restarted");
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
    case "spawn_failed":
    case "rate_limited":
      return of("failed", text(payload.error));
    case "gave_up":
      return of("gaveUp", text(payload.error));
    default:
      return null;
  }
}

export function presentCard(
  detail: kanban.CardDetail,
  owner: OwnerAt,
  assignedAt?: number,
): CardView {
  const parents = new Set(detail.links.parents);
  const parts = kanban.partsOf(detail);
  const wait = kanban.waitsOnPerson(detail.task, detail.events);
  const { body, doneWhen, handling } = splitBody(detail.task.body ?? "");
  return {
    ...toCard(owner, detail.task, assignedAt),
    waiting: wait && { stuck: wait.stuck, reason: wait.reason, since: ms(wait.since) },
    body,
    handling,
    doneWhen,
    check: null,
    sends: 0,
    result: detail.task.result?.trim() || null,
    files: detail.attachments.map((file) => ({
      id: file.id,
      name: file.filename,
      size: file.size,
      mime: file.content_type || "application/octet-stream",
      botId: (file.uploaded_by && owner(file.uploaded_by, ms(file.created_at))) || null,
      by: file.uploaded_by || null,
      at: ms(file.created_at),
    })),
    comments: detail.comments.map((comment) => ({
      id: comment.id,
      author: comment.author,
      text: comment.body,
      at: comment.created_at * 1000,
    })),
    history: oncePerHold(
      detail.events.map((event) => toEvent(owner, event)).filter((event) => event !== null),
    ),
    links: detail.link_tasks.map((link) => ({
      id: link.id,
      title: link.title,
      status: link.status,
      relation: parts.has(link.id) ? "splitInto" : parents.has(link.id) ? "waitsOn" : "waitedBy",
    })),
  };
}

/**
 * The column Hermes must see a card in before it takes a move there: it parks (`scheduled`) only
 * an open card and completes (`done`) only one that is up next, running, blocked or in review.
 */
export function stepBefore(from: string, to: string): "todo" | "ready" | null {
  // A card already parked takes another date only once it is open again.
  if (to === "scheduled" && ["archived", "done", "triage", "scheduled"].includes(from))
    return "todo";
  if (to === "done" && ["archived", "todo", "triage", "scheduled"].includes(from)) return "ready";
  return null;
}

/**
 * Tells open screens when the board changes. While anyone listens it follows Hermes's board event
 * socket, one per server however many screens are open, and lets it go when the last one leaves.
 */
export class BoardDesk extends CompanyDesk {
  private stop: (() => void) | null = null;
  private listening = 0;

  constructor(private readonly source: CompanySource) {
    super();
  }

  /** Company writes can refresh listeners before the owning board sends another event. */
  override changed(): void {
    super.changed();
  }

  override subscribe(listener: () => void): () => void {
    const release = super.subscribe(() => listener());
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
    const { db, hermes, installations } = this.source;
    let stopped = false;
    let unfollow: (() => void) | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let interval: ReturnType<typeof setInterval> | undefined;
    let revision = 0;
    // Companions have no board event socket on the company server. Invalidate once per
    // company while any companion is connected, without reading a board on the server.
    const companions = async (changed: boolean) => {
      if (!installations) return;
      const current = ++revision;
      clearInterval(interval);
      const homes = await companyHomes(db).catch(() => []);
      if (stopped || current !== revision) return;
      if (homes.some((home) => !home.primary && installations.destination(home.id))) {
        interval = setInterval(() => this.changed(), 15_000);
        interval.unref?.();
      }
      if (changed) this.changed();
    };
    const disconnect = installations?.followConnections(() => void companions(true));
    const start = () => {
      hermes().then(
        (hub) => {
          if (stopped) return;
          unfollow = kanban.followBoard(hub.api, () => {
            if (!stopped) this.changed();
          });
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
      disconnect?.();
      clearInterval(interval);
      if (retry) clearTimeout(retry);
      unfollow?.();
    };
    void companions(false);
    start();
  }
}

const desks = new WeakMap<Database, BoardDesk>();

/** The server's one board desk, keyed like every company desk by the server's database. */
export function boardDesk({ db, hermes, installations }: CompanySource): BoardDesk {
  let desk = desks.get(db);
  if (!desk) {
    desk = new BoardDesk({ db, hermes, installations });
    desks.set(db, desk);
  }
  return desk;
}
