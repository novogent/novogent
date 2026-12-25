import { REMINDER_TEXT_MAX, type Reminder } from "@novogent/api/schemas/reminders";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { clip, readableText } from "../index.ts";
import { useApi } from "./api.ts";
import { useWhenBack } from "./put-off.ts";

const NONE: Reminder[] = [];
/** How often the reminders to come are looked at again; the server also says when one is due. */
const LOOK_MS = 30_000;

export type NewReminder = Omit<Reminder, "id">;

/** A message as a reminder keeps it, so it still says what it was about once the message is gone. */
export const reminderText = (text: string): string =>
  clip(readableText(text).trim() || text.trim(), REMINDER_TEXT_MAX);

/** The person's reminders whose time came, the oldest first, and those still to come. */
export function useReminders(enabled = true): {
  due: Reminder[];
  ahead: Reminder[];
  ready: boolean;
} {
  const { orpc } = useApi();
  const list = useQuery({
    ...orpc.reminders.list.queryOptions(),
    enabled,
    meta: { ownErrorState: true },
  });
  const ready = list.data !== undefined;
  const all = list.data?.reminders ?? NONE;
  const [looked, setLooked] = useState(() => Date.now());
  const now = Math.max(looked, list.dataUpdatedAt);
  const waiting = all.some(({ remindAt }) => remindAt > now);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setLooked(Date.now()), LOOK_MS);
    return () => clearInterval(timer);
  }, [waiting]);
  return useMemo(
    () => ({
      due: all.filter(({ remindAt }) => remindAt <= now),
      ahead: all.filter(({ remindAt }) => remindAt > now),
      ready,
    }),
    [all, now, ready],
  );
}

/** Reminds the person of a message, moves a reminder on and closes one, each with Undo. */
export function useRemind() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const when = useWhenBack();
  const onSettled = () => queryClient.invalidateQueries({ queryKey: orpc.reminders.key() });
  const onError = () => tell({ tone: "error", text: t("chat.remind.failed") });
  const undo = (put: () => Promise<unknown>) => ({
    label: t("company.cards.undo"),
    onPress: () => void put().catch(onError).finally(onSettled),
  });
  const close = (id: string, done: boolean) => client.reminders.done({ id, done });
  const set = useMutation({
    mutationFn: (given: NewReminder) => client.reminders.set(given),
    onSuccess: ({ id, remindAt }) =>
      tell({
        text: t("chat.remind.set", { when: when(remindAt) }),
        action: undo(() => close(id, true)),
      }),
    onError,
    onSettled,
  });
  const later = useMutation({
    mutationFn: ({ id, until }: { id: string; until: number }) =>
      client.reminders.move({ id, remindAt: until }),
    onSuccess: ({ remindAt }) => tell({ text: t("chat.remind.set", { when: when(remindAt) }) }),
    onError,
    onSettled,
  });
  const done = useMutation({
    mutationFn: (id: string) => close(id, true),
    onSuccess: ({ id }) =>
      tell({ text: t("company.cards.doneToast"), action: undo(() => close(id, false)) }),
    onError,
    onSettled,
  });
  return {
    set: set.mutate,
    later: later.mutate,
    done: done.mutate,
    /** The reminder a change is on its way for. */
    busy: later.isPending ? later.variables.id : done.isPending ? done.variables : null,
  };
}
