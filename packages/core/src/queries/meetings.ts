import {
  CALL_LANGUAGES,
  callLanguageFor,
  MEETING_HOURS,
  MEETING_LOBBY_MINUTES,
  meetLink,
  type CallLanguage,
  type Meeting,
  type MeetingRefusal,
  type MeetingTask,
  type UpcomingMeeting,
} from "@novogent/api/schemas/meetings";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import { languageName, meetingMoves, meetingStage, notingMinutes, tasksToAdd } from "../index.ts";
import { useApi } from "./api.ts";
import { useBotOf } from "./bots-page.ts";
import { errorCodeOf } from "./error-key.ts";

/** How often a page looks while a call or the writing of its notes runs. */
const MOVING_MS = 3_000;
/** The words of a call leave the device's memory with the page that showed them. */
const PRIVATE = { gcTime: 0, meta: { ownErrorState: true } } as const;

function useRefresh() {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: orpc.meetings.key() }),
    [orpc, queryClient],
  );
}

/** What a call's state, its end and its troubles are called, for the Bot named `name`. */
export function useMeetingWords(name: string) {
  const { t } = useTranslation();
  return {
    title: ({ title }: Pick<Meeting, "title">) => title || t("meetings.untitled"),
    /** One line on where it stands; `now` counts the minutes of a running call. */
    stage: (meeting: Meeting, now: number) => {
      const stage = meetingStage(meeting);
      const count = stage === "noting" ? notingMinutes(meeting, now) : null;
      return count ? t("meetings.stage.notingFor", { count }) : t(`meetings.stage.${stage}`);
    },
    /** What the person can do about a call that runs, or null. */
    hint: ({ state, captions }: Meeting) =>
      state === "waiting"
        ? t("meetings.hint.waiting")
        : state === "noting" && captions
          ? t(captions === "off" ? "meetings.hint.captions" : "meetings.hint.language")
          : null,
    /** Why it ended. */
    reason: ({ reason }: Pick<Meeting, "reason">) =>
      reason &&
      t(`meetings.reason.${reason}`, {
        name,
        minutes: MEETING_LOBBY_MINUTES,
        hours: MEETING_HOURS,
      }),
    trouble: ({ trouble }: Pick<Meeting, "trouble">) =>
      trouble && t(`meetings.trouble.${trouble}`, { name }),
    /** Who took a task on and by when, as the call said it. */
    task: ({ who, when, here }: MeetingTask) =>
      [
        !who
          ? t("meetings.tasks.nobody")
          : here === false
            ? t("meetings.tasks.outside", { who })
            : who,
        when,
      ]
        .filter(Boolean)
        .join(" · "),
  };
}

/** Takes the Bot out of a call, closes its card, and writes notes that failed. */
export function useMeetingActions(name: string) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const refresh = useRefresh();
  const failed = (text: string) => ({
    onError: () => tell({ tone: "error" as const, text }),
    onSettled: refresh,
  });
  return {
    leave: useMutation({
      mutationFn: (id: string) => client.meetings.leave({ id }),
      ...failed(t("meetings.leaveFailed", { name })),
    }),
    close: useMutation({
      mutationFn: (id: string) => client.meetings.seen({ id }),
      onSettled: refresh,
    }),
    again: useMutation({
      mutationFn: (id: string) => client.meetings.write({ id }),
      ...failed(t("meetings.againFailed")),
    }),
  };
}

/** The call whose card stands in the person's chat with the Bot, followed while it runs. */
export function useMeetingCard(botId: string) {
  const { orpc } = useApi();
  const query = useQuery({
    ...orpc.meetings.card.queryOptions({ input: { botId } }),
    refetchInterval: ({ state: { data } }) =>
      data && meetingMoves(data, Date.now()) ? MOVING_MS : false,
    meta: { ownErrorState: true },
  });
  return { meeting: query.data ?? null, now: query.dataUpdatedAt };
}

/** Whether the Bot can take notes in a call, its set-up, and the person's own calls with it. */
export function useMeetings(botId: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const refresh = useRefresh();
  const { name } = useBotOf(botId);
  const query = useQuery({
    ...orpc.meetings.page.queryOptions({ input: { botId } }),
    refetchInterval: ({ state: { data } }) =>
      data?.ready === "settingUp" || data?.meetings.some((each) => meetingMoves(each, Date.now()))
        ? MOVING_MS
        : false,
    meta: { ownErrorState: true },
  });
  const setUp = useMutation({
    mutationFn: () => client.meetings.setUp({ botId }),
    onError: () => tell({ tone: "error", text: t("meetings.setUp.failedStart") }),
    onSettled: refresh,
  });
  const meetings = query.data?.meetings ?? [];
  return {
    query,
    name,
    now: query.dataUpdatedAt,
    running: meetings.find(({ state }) => state !== "ended") ?? null,
    setUp,
  };
}

const LANGUAGES = Object.keys(CALL_LANGUAGES) as CallLanguage[];

/** The form that sends a Bot to one call: a pasted link, or a call from the person's calendar. */
export function useStartMeeting(botId: string, name: string) {
  const { t, i18n } = useTranslation();
  const { client, orpc } = useApi();
  const refresh = useRefresh();
  const [link, setLink] = useState("");
  const [chosen, setChosen] = useState<UpcomingMeeting | null>(null);
  const [language, setLanguage] = useState(() => callLanguageFor(i18n.language));
  const [refused, setRefused] = useState<MeetingRefusal | "failed" | null>(null);
  const upcoming = useQuery({
    ...orpc.meetings.upcoming.queryOptions({ input: { botId } }),
    ...PRIVATE,
  });
  const start = useMutation({
    mutationFn: () =>
      client.meetings.start({
        botId,
        link,
        language,
        // The event's name belongs to its own link only.
        title: chosen?.link === meetLink(link) ? chosen.title.slice(0, 100) : "",
      }),
    onSuccess: (started) => {
      setRefused(started.refused);
      if (started.refused) return;
      setLink("");
      setChosen(null);
    },
    onError: () => setRefused("failed"),
    onSettled: refresh,
  });
  return {
    link,
    setLink: (typed: string) => {
      setLink(typed);
      setRefused(null);
    },
    language,
    setLanguage,
    languages: LANGUAGES.map((value) => ({ value, label: languageName(value, i18n.language) })),
    upcoming,
    chosen: (each: UpcomingMeeting) =>
      chosen?.link === each.link && chosen.startsAt === each.startsAt && link === each.link,
    choose: (each: UpcomingMeeting) => {
      setChosen(each);
      setLink(each.link);
      setRefused(null);
    },
    busy: start.isPending,
    send: () => {
      if (start.isPending) return;
      if (meetLink(link)) start.mutate();
      else setRefused("link");
    },
    linkProblem: refused === "link" ? t("meetings.start.refused.link") : null,
    problem:
      refused === null || refused === "link"
        ? null
        : refused === "failed"
          ? t("meetings.start.failed", { name })
          : t(`meetings.start.refused.${refused}`, { name }),
  };
}

/** One call with its notes, its tasks and, for as long as they are kept, its words. */
export function useMeeting(botId: string, id: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const refresh = useRefresh();
  const { name } = useBotOf(botId);
  const query = useQuery({
    ...orpc.meetings.get.queryOptions({ input: { id } }),
    ...PRIVATE,
    refetchInterval: ({ state: { data } }) =>
      data && meetingMoves(data, Date.now()) ? MOVING_MS : false,
  });
  const actions = useMeetingActions(name);
  const read = query.data?.state === "ended" && query.data.notes !== "writing";
  const { mutate: close } = actions.close;
  // Who reads the outcome here needs no card for it in the chat.
  useEffect(() => {
    if (read) close(id);
  }, [read, id, close]);
  const add = useMutation({
    mutationFn: (tasks: number[]) => client.meetings.addTasks({ id, tasks }),
    onError: () => tell({ tone: "error", text: t("meetings.tasks.failed") }),
    onSettled: refresh,
  });
  return {
    query,
    name,
    now: query.dataUpdatedAt,
    gone: errorCodeOf(query.error) === "NOT_FOUND",
    ...actions,
    add,
    addable: tasksToAdd(query.data?.tasks ?? []),
    forgetWords: async () => {
      await client.meetings.forgetWords({ id });
      await refresh();
    },
    /** The caller leaves the page before the list is read anew without the call. */
    remove: async (then: () => void) => {
      await client.meetings.delete({ id });
      tell({ text: t("meetings.delete.done") });
      then();
      await refresh();
    },
  };
}
