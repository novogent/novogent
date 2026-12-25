import type { Database } from "@novogent/db";
import { replyWithout } from "@novogent/db/schema/reply-without";
import type { mcp } from "@novogent/hermes";
import { and, eq, inArray } from "drizzle-orm";

import { memorySilence } from "../memory/silence";
import type { ChatEvent, HistoryItem } from "../schemas/chat";
import { missingPartSchema, type MissingPart } from "../schemas/missing-parts";
import { BindingError } from "./bindings";
import { runConnectionAction } from "./ability-dispatch";
import type { CompanySource } from "./installations";
import { onReplies } from "./reply-rows";

// Which of a Bot's own parts did not answer while it wrote a reply. Hermes says how each connection
// stands but ties none of it to a message, so the server asks as a turn ends and keeps the answer.

/** A recall runs a moment before the turn it is for says that it began. */
const RECALL_SLACK_MS = 60_000;

const WHY: Partial<Record<mcp.ServerState, MissingPart["why"]>> = {
  down: "failed",
  slow: "slow",
  signIn: "signIn",
};

/** A reply by its stored row, and what the Bot wrote it without. */
export interface ReplyWithout {
  rowId: number;
  parts: MissingPart[];
}

export interface MissingPartsSources {
  db: Database;
  /** How each of the Bot's connections stands as Hermes last saw it, connecting to none. */
  connections(botId: string): Promise<{ name: string; state: mcp.ServerState }[]>;
  /** Whether a recall for the Bot since `since` failed; null when memory is silent and none ran. */
  memoryMissed(botId: string, since: number): boolean | null;
}

const chatKey = (botId: string, topic: string | null) => JSON.stringify([botId, topic]);

export class MissingPartsDesk {
  private readonly followed = new Set<string>();
  /** The parts each chat was told of and that have not answered since, so each is told once. */
  private readonly told = new Map<string, Set<string>>();
  /** Replies looked at: every open stream of a chat tells of the same end. */
  private readonly looked = new Map<string, number>();
  private readonly listeners = new Map<string, Set<(reply: ReplyWithout) => void>>();

  constructor(private readonly sources: MissingPartsSources) {}

  /** Follows a chat's turns for the server's lifetime; a chat followed already is left as it is. */
  follow(
    botId: string,
    topic: string | null,
    live: { observe(observer: (event: ChatEvent) => void): () => void },
  ): void {
    const key = chatKey(botId, topic);
    if (this.followed.has(key)) return;
    this.followed.add(key);
    live.observe(this.observeTurn(botId, topic));
  }

  observeTurn(botId: string, topic: string | null) {
    let startedAt: number | null = null;
    return (event: ChatEvent) => {
      if (event.type === "turn.start") startedAt = event.at;
      if (event.type !== "turn.end") return;
      const at = startedAt;
      startedAt = null;
      if (at !== null && event.status === "complete" && event.assistantRowId !== undefined)
        void this.look(botId, topic, at, event.assistantRowId).catch(() => undefined);
    };
  }

  /** Hears of each reply in a chat that was written without a part. */
  subscribe(botId: string, topic: string | null, listener: (reply: ReplyWithout) => void) {
    const key = chatKey(botId, topic);
    const set = this.listeners.get(key) ?? new Set();
    this.listeners.set(key, set.add(listener));
    return () => {
      set.delete(listener);
      if (set.size === 0 && this.listeners.get(key) === set) this.listeners.delete(key);
    };
  }

  /** Keeps what the reply at `rowId` was written without, each part once until it answers again. */
  async look(botId: string, topic: string | null, startedAt: number, rowId: number) {
    const key = chatKey(botId, topic);
    if (this.looked.get(key) === rowId) return;
    this.looked.set(key, rowId);
    const states = await this.sources.connections(botId).catch(() => []);
    const told = this.told.get(key) ?? new Set<string>();
    this.told.set(key, told);
    const parts: MissingPart[] = [];
    const see = (part: MissingPart, missing: boolean) => {
      const id = `${part.kind}:${part.name ?? ""}`;
      if (!missing) told.delete(id);
      else if (!told.has(id)) {
        told.add(id);
        parts.push(part);
      }
    };
    for (const { name, state } of states) {
      const why = WHY[state];
      // One Hermes has not used since it started says nothing either way.
      if (state !== "unknown")
        see({ kind: "connection", name, why: why ?? "failed" }, why !== undefined);
    }
    const memory = this.sources.memoryMissed(botId, startedAt - RECALL_SLACK_MS);
    if (memory !== null) see({ kind: "memory", name: null, why: "failed" }, memory);
    if (parts.length === 0) return;
    await this.sources.db
      .insert(replyWithout)
      .values({ botId, topic, rowId, parts })
      .onConflictDoNothing();
    for (const listener of this.listeners.get(key) ?? []) listener({ rowId, parts });
  }
}

const desks = new WeakMap<Database, MissingPartsDesk>();

export function missingPartsDesk({ db, hermes, installations }: CompanySource): MissingPartsDesk {
  const known = desks.get(db);
  if (known) return known;
  const desk = new MissingPartsDesk({
    db,
    async connections(botId) {
      const reply = await runConnectionAction({ db, hermes, installations }, botId, {
        op: "states",
      });
      if (reply.op !== "states") throw new BindingError("mismatch");
      return reply.states;
    },
    memoryMissed: (botId, since) => memorySilence(db).missed(botId, since),
  });
  desks.set(db, desk);
  return desk;
}

/** Names on the replies of a history page the parts they were written without. */
export const attachMissingParts = (
  db: Pick<Database, "select">,
  botId: string,
  items: readonly HistoryItem[],
): Promise<HistoryItem[]> =>
  onReplies(
    items,
    (rowIds) =>
      db
        .select()
        .from(replyWithout)
        .where(and(eq(replyWithout.botId, botId), inArray(replyWithout.rowId, rowIds))),
    ({ parts }) => ({ without: missingPartSchema.array().catch([]).parse(parts) }),
  );
