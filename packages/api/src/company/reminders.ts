import { randomBytes } from "node:crypto";

import { readSharedOne } from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import { reminder } from "@novogent/db/schema/reminders";
import { and, asc, count, eq, isNotNull, isNull, lt, lte } from "drizzle-orm";
import type { z } from "zod";

import { accessFor, type Access } from "../access/access";
import { notifierFor } from "../push/notifier";
import { conversationPlace } from "../schemas/conversation";
import { REMINDERS_MAX, type Reminder, type setReminderSchema } from "../schemas/reminders";
import { requirePutOffTime } from "./put-off";
import { takesPart } from "./shared";

/** How long a done reminder can still be brought back. */
const DONE_KEPT_MS = 7 * 86_400_000;
/** The longest one timer waits; a later moment is timed again from there. */
const MAX_TIMER_MS = 6 * 3_600_000;

type Row = typeof reminder.$inferSelect;

export class ReminderNotFound extends Error {}
export class TooManyReminders extends Error {}

const toReminder = ({ id, chat, rowId, role, text, remindAt }: Row): Reminder => ({
  id,
  chat,
  rowId,
  role,
  text,
  remindAt: remindAt.getTime(),
});

/**
 * Whether the person may still open the conversation. One that was deleted leaves no record, so its
 * reminders stay with the words they kept; one that went on without the person hides them.
 */
export async function stillOpen(db: Database, access: Access, chat: string): Promise<boolean> {
  const place = conversationPlace(chat);
  if (!place) return false;
  if (place.kind === "group") {
    const group = await readSharedOne(db, place.groupId);
    return !group || takesPart(access, group);
  }
  if (place.topic === null) return access.may(place.botId, "message");
  const shared = await readSharedOne(db, place.topic);
  return shared ? takesPart(access, shared) : access.may(place.botId, "message");
}

/**
 * The messages people asked to be reminded of. Each is one person's own: at its time it stands under
 * their For you and a note reaches their devices, and no Bot starts or hears of it.
 */
export class ReminderDesk {
  private readonly listeners = new Set<(userId: string) => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;

  constructor(
    private readonly db: Database,
    private readonly now: () => number = Date.now,
  ) {}

  /** Calls `listener` with the person whose reminders changed or came due. */
  subscribe(listener: (userId: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Times the next one; a reminder that came due while the server was away is told now. */
  async start(): Promise<void> {
    this.stopped = false;
    await this.schedule();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** The person's open reminders, the next first, of the conversations they may still open. */
  async list(access: Access): Promise<Reminder[]> {
    if (!access.person) return [];
    const rows = await this.db
      .select()
      .from(reminder)
      .where(and(eq(reminder.userId, access.person.id), isNull(reminder.doneAt)))
      .orderBy(asc(reminder.remindAt));
    const open = new Map<string, boolean>();
    for (const chat of new Set(rows.map((row) => row.chat)))
      open.set(chat, await stillOpen(this.db, access, chat));
    return rows.filter((row) => open.get(row.chat)).map(toReminder);
  }

  async set(userId: string, given: z.infer<typeof setReminderSchema>): Promise<Reminder> {
    requirePutOffTime(given.remindAt, this.now());
    const [held] = await this.db
      .select({ open: count() })
      .from(reminder)
      .where(and(eq(reminder.userId, userId), isNull(reminder.doneAt)));
    if ((held?.open ?? 0) >= REMINDERS_MAX) throw new TooManyReminders();
    const id = randomBytes(12).toString("base64url");
    await this.db
      .insert(reminder)
      .values({ ...given, id, userId, remindAt: new Date(given.remindAt) });
    this.changed(userId);
    void this.schedule();
    return { ...given, id };
  }

  /** Later: the reminder comes back at another time and is told again. */
  async move(userId: string, id: string, remindAt: number): Promise<Reminder> {
    requirePutOffTime(remindAt, this.now());
    return this.update(userId, id, { remindAt: new Date(remindAt), toldAt: null });
  }

  done(userId: string, id: string, done: boolean): Promise<Reminder> {
    return this.update(userId, id, { doneAt: done ? new Date(this.now()) : null });
  }

  private async update(
    userId: string,
    id: string,
    values: Partial<typeof reminder.$inferInsert>,
  ): Promise<Reminder> {
    const [row] = await this.db
      .update(reminder)
      .set(values)
      .where(and(eq(reminder.id, id), eq(reminder.userId, userId)))
      .returning();
    if (!row) throw new ReminderNotFound(id);
    this.changed(userId);
    void this.schedule();
    return toReminder(row);
  }

  /** Lets go of old done ones, tells those that are due and times the next. */
  private async schedule(): Promise<void> {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const now = new Date(this.now());
    await this.db
      .delete(reminder)
      .where(
        and(
          isNotNull(reminder.doneAt),
          lt(reminder.doneAt, new Date(now.getTime() - DONE_KEPT_MS)),
        ),
      );
    // Marked before it is told, so two overlapping looks never tell one twice.
    const due = await this.db
      .update(reminder)
      .set({ toldAt: now })
      .where(and(isNull(reminder.doneAt), isNull(reminder.toldAt), lte(reminder.remindAt, now)))
      .returning();
    for (const row of due) await this.tell(row);
    const [next] = await this.db
      .select({ at: reminder.remindAt })
      .from(reminder)
      .where(and(isNull(reminder.doneAt), isNull(reminder.toldAt)))
      .orderBy(asc(reminder.remindAt))
      .limit(1);
    if (!next || this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(
      () => void this.schedule(),
      Math.min(Math.max(0, next.at.getTime() - this.now()), MAX_TIMER_MS),
    );
    this.timer.unref?.();
  }

  private async tell({ id, userId, chat, rowId, text, remindAt }: Row): Promise<void> {
    this.changed(userId);
    const access = await accessFor({ db: this.db }, userId);
    if (!(await stillOpen(this.db, access, chat))) return;
    let notifier;
    try {
      notifier = notifierFor(this.db);
    } catch {
      return;
    }
    await notifier.hear({
      kind: "note",
      eventId: `reminder:${id}:${remindAt.getTime()}`,
      fact: { kind: "reminder", botId: "", botName: "", forUser: userId, id, chat, rowId, text },
    });
  }

  private changed(userId: string): void {
    for (const listener of this.listeners) listener(userId);
  }
}

const desks = new WeakMap<Database, ReminderDesk>();

/** The one desk of the installation that owns `db`. */
export function reminderDesk(db: Database): ReminderDesk {
  let desk = desks.get(db);
  if (!desk) desks.set(db, (desk = new ReminderDesk(db)));
  return desk;
}
