import { z } from "zod";

import { conversationSchema } from "./conversation.ts";

/** The first words a reminder keeps, so it still says what it was about once the message is gone. */
export const REMINDER_TEXT_MAX = 500;
/** How many open reminders one person may have. */
export const REMINDERS_MAX = 200;

const idSchema = z.string().min(1).max(64);
/** Epoch ms; the client picks it on the reader's clock, at most a month on. */
const remindAtSchema = z.number().int().positive();

export const setReminderSchema = z.object({
  chat: conversationSchema,
  /** The message's stored row, which the way back goes to; null in a group, whose messages have none. */
  rowId: z.number().int().positive().nullable(),
  role: z.enum(["user", "assistant"]),
  text: z.string().trim().min(1).max(REMINDER_TEXT_MAX),
  remindAt: remindAtSchema,
});

/** A message its person asked to be reminded of; it stands under For you from `remindAt` on. */
export const reminderSchema = setReminderSchema.extend({ id: idSchema });
export type Reminder = z.infer<typeof reminderSchema>;

export const moveReminderSchema = z.object({ id: idSchema, remindAt: remindAtSchema });

/** `done` false takes a Done back. */
export const doneReminderSchema = z.object({ id: idSchema, done: z.boolean() });
