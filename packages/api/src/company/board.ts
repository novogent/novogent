import type { Database } from "@novogent/db";
import { kanban, type HermesHub } from "@novogent/hermes";

import {
  BOARD_COLUMNS,
  cardStatusSchema,
  type Board,
  type BoardCard,
  type CardEvent,
  type CardHold,
  type CardStatus,
  type CardView,
} from "../schemas/board";
import { CompanyDesk } from "./desk";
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

const ms = (seconds: number | null | undefined) =>
  typeof seconds === "number" ? seconds * 1000 : null;

/** A status Hermes may add later lands in `todo`, as Hermes's own board buckets it. */
const statusOf = (value: string): CardStatus => cardStatusSchema.catch("todo").parse(value);

type OwnerAt = Awaited<ReturnType<typeof ownersAt>>;

export function toCard(owner: OwnerAt, card: kanban.BoardCard, assignedAt?: number): BoardCard {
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
  const wait = kanban.waitsOnPerson(detail.task, detail.events);
  return {
    ...toCard(owner, detail.task, assignedAt),
    waiting: wait && { stuck: wait.stuck, reason: wait.reason },
    body: detail.task.body ?? "",
    result: detail.task.result?.trim() || null,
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
      relation: parents.has(link.id) ? "waitsOn" : "splitInto",
    })),
  };
}

/**
 * The column Hermes must see a card in before it takes a move there: it parks (`scheduled`) only
 * an open card and completes (`done`) only one that is up next, running, blocked or in review.
 */
export function stepBefore(from: string, to: string): "todo" | "ready" | null {
  if (to === "scheduled" && ["archived", "done", "triage"].includes(from)) return "todo";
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
