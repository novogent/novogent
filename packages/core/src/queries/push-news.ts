import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import type { GroupsState } from "../groups/use-groups.ts";
import {
  BudgetNews,
  DecisionNews,
  ColleagueNews,
  type DesktopNote,
  GroupNews,
  type NoteChoices,
  LaterNews,
  ReminderNews,
  UNREAD_CHOICES,
} from "../notifications/desktop.ts";
import type { NoteTranslate } from "../notifications/notes.ts";
import { useApi } from "./api.ts";
import { useReminders } from "./reminders.ts";

// The notes an app writes itself while it runs, where no push reaches it: the desktop app and an
// iPhone. `notify` is undefined where the server's push tells the person instead.

type Notify = ((note: DesktopNote) => void) | undefined;

/** The person's choices, the most careful ones when they cannot be read, undefined until then. */
export function useNoteRules(enabled = true): NoteChoices | undefined {
  const { orpc } = useApi();
  // The same query as Settings > Notifications, so a change there applies at once.
  const overview = useQuery({
    ...orpc.notifications.overview.queryOptions({ input: {} }),
    enabled,
    meta: { ownErrorState: true },
  });
  return overview.data ?? (overview.isError ? UNREAD_CHOICES : undefined);
}

/** A note when a budget starts telling people or stops Bots while the app runs. */
export function useBudgetNews(
  choices: NoteChoices | undefined,
  botName: (id: string) => string,
  notify: Notify,
): void {
  const { orpc } = useApi();
  const { t, i18n } = useTranslation();
  const state = useQuery({
    ...orpc.budget.state.queryOptions(),
    enabled: notify !== undefined,
    meta: { ownErrorState: true },
  });
  const news = useRef<BudgetNews | null>(null);
  const language = i18n.resolvedLanguage ?? i18n.language;

  useEffect(() => {
    if (!notify) news.current = null;
    if (!notify || !choices || !state.data) return;
    news.current ??= new BudgetNews();
    const say: NoteTranslate = (key, values) => t(key, values ?? {});
    for (const note of news.current.hear(state.data, choices, botName, say, language)) notify(note);
  }, [state.data, choices, botName, t, language, notify]);
}

/** A note when the time of a message the person asked to be reminded of comes. */
export function useReminderNews(choices: NoteChoices | undefined, notify: Notify): void {
  const { t } = useTranslation();
  const { due, ready } = useReminders(notify !== undefined);
  const news = useRef<ReminderNews | null>(null);

  useEffect(() => {
    if (!notify) news.current = null;
    if (!notify || !choices || !ready) return;
    news.current ??= new ReminderNews();
    const say: NoteTranslate = (key, values) => t(key, values ?? {});
    for (const note of news.current.hear(due, choices, say)) notify(note);
  }, [due, ready, choices, t, notify]);
}

/** A note when a message the person set for later could not go. */
export function useLaterNews(choices: NoteChoices | undefined, notify: Notify): void {
  const { orpc } = useApi();
  const { t } = useTranslation();
  const list = useQuery({
    ...orpc.later.list.queryOptions(),
    enabled: notify !== undefined,
    meta: { ownErrorState: true },
  });
  const news = useRef<LaterNews | null>(null);

  useEffect(() => {
    if (!notify) news.current = null;
    if (!notify || !choices || !list.data) return;
    news.current ??= new LaterNews();
    const say: NoteTranslate = (key, values) => t(key, values ?? {});
    for (const note of news.current.hear(list.data.messages, choices, say)) notify(note);
  }, [list.data, choices, t, notify]);
}

/** A note when a colleague asks for something or the person's own request to them is over. */
export function useColleagueNews(choices: NoteChoices | undefined, notify: Notify): void {
  const { orpc } = useApi();
  const { t } = useTranslation();
  const options = { enabled: notify !== undefined, meta: { ownErrorState: true } };
  const received = useQuery({ ...orpc.colleagues.received.queryOptions(), ...options });
  const sent = useQuery({ ...orpc.colleagues.sent.queryOptions(), ...options });
  const news = useRef<ColleagueNews | null>(null);
  // The same answer read again is news once a time in it came.
  const [readReceived, readSent] = [received.dataUpdatedAt, sent.dataUpdatedAt];

  useEffect(() => {
    if (!notify) news.current = null;
    if (!notify || !choices || !received.data || !sent.data) return;
    news.current ??= new ColleagueNews();
    const say: NoteTranslate = (key, values) => t(key, values ?? {});
    const { requests } = received.data;
    for (const note of news.current.hear(requests, sent.data.requests, choices, say)) notify(note);
  }, [received.data, sent.data, readReceived, readSent, choices, t, notify]);
}

/** A note when a Bot in one of the person's groups starts waiting for their OK. */
export function useGroupNews(
  { status, groups }: Pick<GroupsState, "status" | "groups">,
  choices: NoteChoices | undefined,
  botName: (id: string) => string,
  notify: Notify,
): void {
  const { t } = useTranslation();
  const news = useRef<GroupNews | null>(null);

  useEffect(() => {
    if (!notify) news.current = null;
    if (!notify || !choices || status !== "ready") return;
    news.current ??= new GroupNews();
    const say: NoteTranslate = (key, values) => t(key, values ?? {});
    for (const note of news.current.hear(groups, choices, botName, say)) notify(note);
  }, [status, groups, choices, botName, t, notify]);
}

/** A note for each decision that starts waiting while the app runs. */
export function useDecisionNews(
  choices: NoteChoices | undefined,
  botName: (id: string) => string,
  notify: Notify,
): void {
  const { orpc } = useApi();
  const { t } = useTranslation();
  const pending = useQuery({
    ...orpc.company.waiting.queryOptions(),
    enabled: notify !== undefined,
    meta: { ownErrorState: true },
  });
  const news = useRef<DecisionNews | null>(null);

  useEffect(() => {
    if (!notify) news.current = null;
    if (!notify || !choices || !pending.data) return;
    news.current ??= new DecisionNews();
    const say: NoteTranslate = (key, values) => t(key, values ?? {});
    for (const note of news.current.hear(pending.data.decisions, choices, botName, say))
      notify(note);
  }, [pending.data, choices, botName, t, notify]);
}
