import { conversationPlace } from "@novogent/api/schemas/conversation";
import type { Reminder } from "@novogent/api/schemas/reminders";
import { useRemind, useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { AlarmClock, ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { useBotOf } from "@/components/connections/bot-subpage";
import { useShell } from "@/components/shell/shell-context";

import { LaterMenu } from "./later-menu";

/** Where a message stands, in words: the Bot's name or the group's. */
export function usePlaceName(chat: string): string {
  const { t } = useTranslation();
  const place = conversationPlace(chat);
  const { groups } = useShell();
  const bot = useBotOf(place?.kind === "chat" ? place.botId : "");
  if (place?.kind !== "group") return bot.name;
  return groups.groups.find(({ id }) => id === place.groupId)?.name ?? t("chat.remind.group");
}

/** The way back to the message; in a group, whose messages have no place of their own, to its end. */
export function ShowInChat({ chat, rowId }: { chat: string; rowId: number | null }) {
  const { t } = useTranslation();
  const place = conversationPlace(chat);
  if (!place) return null;
  const look = {
    "data-action": "show-in-chat",
    className: buttonVariants({ size: "sm", variant: "primary" }),
    children: t("chat.pins.show"),
  };
  if (place.kind === "group")
    return <Link to="/groups/$groupId" params={{ groupId: place.groupId }} {...look} />;
  return (
    <Link
      to="/bots/$botId"
      params={{ botId: place.botId }}
      search={{
        ...(place.topic === null ? {} : { topic: place.topic }),
        ...(rowId === null ? {} : { row: rowId }),
      }}
      {...look}
    />
  );
}

/**
 * The messages the person asked to be reminded of whose time came, one card each with its first
 * words, the way back, Later and Done. Nobody else sees them.
 */
export function DueReminders({ reminders }: { reminders: readonly Reminder[] }) {
  const { t } = useTranslation();
  if (reminders.length === 0) return null;
  return (
    <ul id="for-you-reminders" aria-label={t("chat.remind.due")} className="flex flex-col gap-3">
      {reminders.map((reminder) => (
        <DueReminder key={reminder.id} reminder={reminder} />
      ))}
    </ul>
  );
}

function DueReminder({ reminder }: { reminder: Reminder }) {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  const remind = useRemind();
  const name = usePlaceName(reminder.chat);
  const busy = remind.busy === reminder.id;
  return (
    <li data-reminder={reminder.id} className="card flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 flex-none place-items-center rounded-full bg-highlight text-highlight-ink"
        >
          <AlarmClock className="size-4.5" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-3 font-heading text-subhead font-medium text-pretty break-words compact:text-title">
            {reminder.text}
          </p>
          <p className="mt-0.5 text-footnote text-ink-2">
            {t("chat.remind.asked", { name, when: moment(reminder.remindAt) })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button data-action="reminder-done" busy={busy} onClick={() => remind.done(reminder.id)}>
          {t("company.cards.done")}
        </Button>
        <LaterMenu disabled={busy} onPick={(until) => remind.later({ id: reminder.id, until })} />
        <ShowInChat chat={reminder.chat} rowId={reminder.rowId} />
      </div>
    </li>
  );
}

/** The reminders still to come, folded to how many and when the next one is. */
export function RemindersAhead({ reminders }: { reminders: readonly Reminder[] }) {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const [next] = reminders;
  if (!next) return null;
  return (
    <section data-reminders-ahead={reminders.length}>
      <Button
        variant="accent"
        size="sm"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((was) => !was)}
      >
        {t("chat.remind.ahead", { count: reminders.length, when: moment(next.remindAt) })}
        <ChevronDown aria-hidden className={cn("transition-transform", open && "rotate-180")} />
      </Button>
      <ul id={listId} hidden={!open} className="card mt-1 py-1">
        {reminders.map((reminder) => (
          <AheadRow key={reminder.id} reminder={reminder} />
        ))}
      </ul>
    </section>
  );
}

function AheadRow({ reminder }: { reminder: Reminder }) {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  const remind = useRemind();
  const name = usePlaceName(reminder.chat);
  return (
    <li className="flex min-h-14 items-center gap-3 py-2 ps-3.5 pe-2.5 not-first:separator-t">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-subhead font-medium">{reminder.text}</span>
        <span className="truncate text-footnote text-ink-2">
          {t("chat.remind.comes", { name, when: moment(reminder.remindAt) })}
        </span>
      </span>
      <Button
        size="sm"
        data-action="reminder-drop"
        aria-label={t("chat.remind.dropNamed", { text: reminder.text })}
        busy={remind.busy === reminder.id}
        onClick={() => remind.done(reminder.id)}
      >
        {t("chat.remind.drop")}
      </Button>
    </li>
  );
}
