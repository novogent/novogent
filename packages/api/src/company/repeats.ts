import type { Database } from "@novogent/db";
import { botRepeat } from "@novogent/db/schema/worth";
import { and, desc, eq, gte, isNull, lt, ne } from "drizzle-orm";

import type { Access } from "../access/access";
import { BOT_ACTION_DAYS, type Repeat } from "../schemas/actions";
import type { ActionArgs } from "./actions";
import { CompanyDesk } from "./desk";
import { othersLooks } from "./others-looks";
import type { WorkNamer } from "./work-cost";

// A Bot that makes the same call over and over (ADR-024). Hermes refuses the call and tells the Bot
// to change its approach; what a person sees of it is decided here: the chat's one line at the first
// refusal, and an item in For you when it goes on or when nobody reads along.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

type Rights = Pick<Access, "sees" | "may" | "person">;
type Row = typeof botRepeat.$inferSelect;
type Action = ActionArgs["actions"][number];

/** One conversation, routine or card; a run's session is new every time and names none. */
const placeOf = ({ kind, workId, session }: Pick<Row, "kind" | "workId" | "session">) =>
  kind ? `${kind}:${workId}` : (session ?? "");

export class RepeatDesk extends CompanyDesk {
  constructor(
    private readonly db: Database,
    now?: () => number,
  ) {
    super(now);
  }

  /**
   * Keeps the refused repeats of one batch, and answers for each action how often its call was made
   * when it is the first refusal of its turn, which is the one the chat shows; else null.
   */
  note(botId: string, actions: readonly Action[]): Promise<(number | null)[]> {
    if (!actions.some(({ repeat }) => repeat)) return Promise.resolve(actions.map(() => null));
    return this.exclusive(async () => {
      const first: (number | null)[] = [];
      for (const action of actions) first.push(await this.keep(botId, action));
      return first;
    });
  }

  private async keep(botId: string, action: Action): Promise<number | null> {
    const { repeat, tool, summary, session } = action;
    if (!repeat) return null;
    const now = this.now();
    const { turn, tries, run } = repeat;
    const at = and(eq(botRepeat.botId, botId), eq(botRepeat.turn, turn));
    const [known] = await this.db.select().from(botRepeat).where(at);
    const place = { kind: run?.kind ?? null, workId: run?.id ?? null, session };
    const told =
      known?.told ||
      ((known !== undefined || run !== null) &&
        !(await this.toldLately(botId, turn, tool, placeOf(place), now)));
    const row = {
      ...place,
      tool,
      summary,
      tries,
      refusals: (known?.refusals ?? 0) + 1,
      told,
      at: new Date(now),
    };
    await this.db
      .insert(botRepeat)
      .values({ botId, turn, ...row })
      .onConflictDoUpdate({ target: [botRepeat.botId, botRepeat.turn], set: row });
    await this.db
      .delete(botRepeat)
      .where(lt(botRepeat.at, new Date(now - BOT_ACTION_DAYS * DAY_MS)));
    if (told) this.changed();
    return known ? null : tries;
  }

  /** Whether a person was told of this tool in the same place within the last hour. */
  private async toldLately(
    botId: string,
    turn: string,
    tool: string,
    place: string,
    now: number,
  ): Promise<boolean> {
    const rows = await this.db
      .select()
      .from(botRepeat)
      .where(
        and(
          eq(botRepeat.botId, botId),
          eq(botRepeat.tool, tool),
          eq(botRepeat.told, true),
          ne(botRepeat.turn, turn),
          gte(botRepeat.at, new Date(now - HOUR_MS)),
        ),
      );
    return rows.some((row) => placeOf(row) === place);
  }

  /** The told repeats of the last day nobody has closed, newest first, of the Bots `access` sees. */
  private async open(access: Rights): Promise<Row[]> {
    const rows = await this.db
      .select()
      .from(botRepeat)
      .where(
        and(
          eq(botRepeat.told, true),
          isNull(botRepeat.closedAt),
          gte(botRepeat.at, new Date(this.now() - DAY_MS)),
        ),
      )
      .orderBy(desc(botRepeat.at));
    return rows.filter((row) => access.sees(row.botId));
  }

  /**
   * What the caller may read of them. A routine's and a card's are for whoever may give the Bot
   * work, but for another person's look; a conversation's only for the person it is with, as
   * `readable` picks the sessions.
   */
  async list(
    access: Rights,
    named: WorkNamer,
    readable: (botId: string, sessions: ReadonlySet<string>) => Promise<ReadonlySet<string>>,
    topicOf: (botId: string, session: string) => Promise<string | null>,
  ): Promise<Repeat[]> {
    const found: Repeat[] = [];
    const looks = await othersLooks(this.db, access);
    for (const row of await this.open(access)) {
      const { botId, turn, tool, summary, tries, refusals, kind, workId, session } = row;
      const shown = { botId, turn, tool, summary, tries, refusals, at: row.at.getTime() };
      if (kind && workId) {
        if (looks.some((look) => look.botId === botId && look.routineId === workId)) continue;
        const work = await named({ botId, kind, workId });
        if (work.state === "open" && access.may(botId, "assign"))
          found.push({ ...shown, work: { kind, id: work.id, name: work.name }, topic: null });
        continue;
      }
      if (!session || !(await readable(botId, new Set([session]))).has(session)) continue;
      found.push({ ...shown, work: null, topic: await topicOf(botId, session) });
    }
    return found;
  }

  /** Takes an item off For you; the record stays with the Bot's actions. */
  async close(botId: string, turn: string): Promise<void> {
    await this.db
      .update(botRepeat)
      .set({ closedAt: new Date(this.now()) })
      .where(and(eq(botRepeat.botId, botId), eq(botRepeat.turn, turn)));
    this.changed();
  }

  /** The Hermes work a repeat is of; null once it is closed or gone. */
  async workOf(botId: string, turn: string): Promise<{ kind: Row["kind"]; id: string } | null> {
    const [row] = await this.db
      .select()
      .from(botRepeat)
      .where(and(eq(botRepeat.botId, botId), eq(botRepeat.turn, turn)));
    return row ? { kind: row.kind, id: row.workId ?? "" } : null;
  }
}

const desks = new WeakMap<Database, RepeatDesk>();

export function repeatDesk(db: Database): RepeatDesk {
  const known = desks.get(db) ?? new RepeatDesk(db);
  desks.set(db, known);
  return known;
}
