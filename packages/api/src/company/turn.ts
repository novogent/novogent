import { user } from "@novogent/db/schema/auth";
import {
  submissionAuthor,
  type BotConnection,
  type TranscriptPage,
  type TranscriptRow,
} from "@novogent/hermes";
import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Person, ServerContext } from "../context";

/**
 * The account id of the person whose message started the running turn: `running` is the submission
 * Hermes names as that turn's start, and it counts only while it is also the newest message row's.
 * The newest row alone names whoever wrote before a hidden turn, whose row Hermes leaves out. Null
 * for that turn, a routine, a card, another Bot, a messaging app, and once another message joined.
 */
export function turnAuthor(rows: readonly TranscriptRow[], running: string | null): string | null {
  const latest = rows
    .filter((row) => row.role === "user")
    .sort((a, b) => (a.row_id ?? 0) - (b.row_id ?? 0))
    .at(-1);
  const meta = z.object({ submission_id: z.string() }).safeParse(latest?.display_metadata);
  const author =
    meta.success && meta.data.submission_id === running ? submissionAuthor(running) : null;
  return author ? author.slice("person:".length) : null;
}

/** How far back the turn's message is looked for: pages of the transcript's newest rows. */
const TURN_PAGES = 20;
const TURN_PAGE_ROWS = 100;

/**
 * The transcript's rows from the newest back to the page holding the newest message. A turn of many
 * tool calls puts its message far behind the newest rows, so one page of them would miss it.
 */
export async function rowsToNewestMessage(
  read: (cursor?: string) => Promise<TranscriptPage>,
): Promise<TranscriptRow[]> {
  const rows: TranscriptRow[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < TURN_PAGES; page += 1) {
    const got = await read(cursor);
    rows.push(...got.rows);
    if (got.rows.some((row) => row.role === "user") || !got.nextCursor) break;
    cursor = got.nextCursor;
  }
  return rows;
}

/** What `turnPerson` reads of a Bot's connection to Hermes. */
type TurnChat = Pick<BotConnection, "runningSubmission" | "transcript">;

/** Read the turn again after paging. A later turn in the same chat never inherits its predecessor. */
export async function confirmedSubmission(bot: TurnChat, session: string) {
  const running = await bot.runningSubmission(session);
  if (!running || !submissionAuthor(running)) return null;
  const rows = await rowsToNewestMessage((cursor) =>
    bot.transcript(session, { limit: TURN_PAGE_ROWS, ...(cursor ? { cursor } : {}) }),
  );
  return turnAuthor(rows, running) && (await bot.runningSubmission(session)) === running
    ? running
    : null;
}

export async function turnPerson(
  db: ServerContext["db"],
  proof: () => Promise<string | null>,
): Promise<Person | null> {
  const confirmed = await proof().catch(() => null);
  const id = submissionAuthor(confirmed)?.slice("person:".length);
  if (!id) return null;
  const [found] = await db.select().from(user).where(eq(user.id, id));
  return found ?? null;
}
