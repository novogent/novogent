import { FOLLOWING_DAYS, type Matter, type MatterEntry } from "@novogent/api/schemas/following";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  endMatter,
  pauseMatter,
  readableLine,
  resumeMatter,
  type MatterChange,
  type MatterStep,
} from "../index.ts";
import { useApi } from "./api.ts";
import { useHistoryLine, useWhen } from "./board.ts";
import { useRoutineWords } from "./routines.ts";
import { useRunWords } from "./run-words.ts";
import { usePlacedWaitWords } from "./waits.ts";

const REFRESH_MS = 30_000;
const DAY_MS = 86_400_000;
/** A count that starts this much later than asked for says since when it counts. */
const SHORT_MS = 3_600_000;

/** What a Bot looks after between chats, the newest change first, and what ended lately. */
export function useFollowing(botId: string) {
  const { orpc } = useApi();
  const query = useQuery({
    ...orpc.following.list.queryOptions({ input: { botId } }),
    refetchInterval: REFRESH_MS,
    meta: { ownErrorState: true },
  });
  const matters = query.data?.matters ?? [];
  return {
    query,
    open: matters.filter(({ over }) => over === null),
    over: matters.filter(({ over }) => over !== null),
    partial: query.data?.partial ?? false,
  };
}

/** A matter in words, beside the name of its Bot. */
export function useMatterWords(name: string) {
  const { t } = useTranslation();
  const routines = useRoutineWords();
  const waitWords = usePlacedWaitWords();
  const when = useWhen();

  /** What it waits for now: a task's day, a wait's deadline, a routine's next look. */
  const waitsFor = (matter: Matter): string[] => [
    ...matter.cards.flatMap(({ status, until }) =>
      status === "blocked"
        ? [t("following.needsYou")]
        : status === "scheduled" && until
          ? [t("board.comesBackAt", { time: when.ahead(until) })]
          : [],
    ),
    ...matter.waits.map((wait) => waitWords(name, wait)),
    ...matter.routines.flatMap(({ status, nextRunAt, looksAt }) =>
      status === "on" && nextRunAt !== null
        ? [
            t(looksAt ? "following.nextLook" : "following.nextRun", {
              when: routines.moment(nextRunAt),
            }),
          ]
        : [],
    ),
  ];

  return {
    title: (matter: Matter) => {
      const [first] = matter.routines;
      return matter.key.startsWith("routine:") && first ? routines.name(first) : matter.title;
    },
    /** The newest word on it in one line, or how it stands while its Bot said nothing. */
    state: (matter: Matter): string => {
      if (matter.over === "gone") return t("following.gone");
      if (matter.latest) return readableLine(matter.latest.text);
      if (matter.over) return t(`following.${matter.over}`);
      const [card] = matter.cards;
      if (card) return t(`board.columns.${card.status}`);
      return matter.routines.length > 0
        ? t("following.quiet")
        : (waitsFor(matter)[0] ?? t("following.quiet"));
    },
    /** What stands beside it: that it is paused, that its task is gone, that a routine fails. */
    notes: (matter: Matter): string[] => [
      ...(resumeMatter(matter) ? [t("following.paused")] : []),
      ...(matter.taskGone && matter.over !== "gone" ? [t("following.taskGone")] : []),
      ...(matter.routines.some((each) => each.failing) ? [t("following.failing")] : []),
    ],
    /** How often its watching routines looked, and how often that woke the Bot. */
    looks: (matter: Matter): string[] =>
      matter.routines.flatMap(({ looks, looksAt }) => {
        if (!looks || looksAt === null) return [];
        const woke =
          looks.woke === 0
            ? t("following.neverWoke", { name })
            : t("following.woke", { count: looks.woke, name });
        const late = looks.since - (Date.now() - FOLLOWING_DAYS * DAY_MS) > SHORT_MS;
        return [
          late
            ? t("following.lookedSince", {
                count: looks.looked,
                when: routines.moment(looks.since),
                woke,
              })
            : t("following.looked", { count: looks.looked, woke }),
        ];
      }),
    at: ({ at }: Matter) => (at === null ? null : when.stamp(at)),
    waitsFor,
    routineName: routines.name,
  };
}

/** What happened in one matter, the newest first; read once somebody opens it. */
export function useMatterHistory(botId: string, matter: Matter, open: boolean) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const bots = useQuery(orpc.bots.list.queryOptions());
  const query = useQuery({
    ...orpc.following.history.queryOptions({ input: { botId, matter: matter.key } }),
    enabled: open,
    refetchInterval: REFRESH_MS,
    meta: { ownErrorState: true },
  });
  const cardLine = useHistoryLine(bots.data ?? []);
  const runs = useRunWords();
  const when = useWhen();
  const text = (entry: MatterEntry): string => {
    switch (entry.kind) {
      case "card":
        return cardLine(entry.event);
      case "run":
        return entry.run.output
          ? [
              entry.run.outcome === "cut" ? runs.status(entry.run) : null,
              readableLine(entry.run.output),
            ]
              .filter(Boolean)
              .join(" · ")
          : (runs.instead(entry.run) ?? runs.status(entry.run) ?? t("routines.runs.unknown"));
      case "wait":
        return t(`following.wait.${entry.end ?? "began"}`, { label: entry.label });
    }
  };
  return {
    query,
    entries: (query.data?.entries ?? []).map((entry, index) => ({
      key: `${entry.kind}-${entry.at}-${index}`,
      kind: entry.kind,
      time: when.stamp(entry.at),
      text: text(entry),
    })),
  };
}

/** Pause, go on and end for one matter. A press changes every part of it, one after another. */
export function useMatterActions(botId: string, matter: Matter) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const send = async (step: MatterStep): Promise<void> => {
    switch (step.kind) {
      case "routine":
        await client.routines.setOn({ botId, routineId: step.id, on: step.on });
        return;
      case "removeRoutine":
        await client.routines.remove({ botId, routineId: step.id });
        return;
      case "card":
        await client.board.move({
          id: step.id,
          to: step.to,
          // A day that has passed by now would be refused.
          ...(step.until && step.until > Date.now() ? { until: step.until } : {}),
        });
        return;
      case "wait": {
        const { id, topic } = step.wait;
        const place = { botId, ...(topic === null ? {} : { topic }) };
        await client.waits.cancel({ ...place, id, canceled: step.canceled });
      }
    }
  };
  const mutation = useMutation({
    mutationFn: async (steps: readonly MatterStep[]) => {
      for (const step of steps) await send(step);
    },
    onError: () => tell({ tone: "error", text: t("following.failed") }),
    onSettled: () => {
      for (const key of [
        orpc.following.key(),
        orpc.routines.key(),
        orpc.board.key(),
        orpc.waits.key(),
      ])
        void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const run = (change: MatterChange | null, done: string) => {
    if (!change) return;
    const { steps, undo } = change;
    mutation.mutate(steps, {
      onSuccess: () =>
        tell({
          tone: "success",
          text: done,
          ...(undo
            ? { action: { label: t("board.card.undo"), onPress: () => mutation.mutate(undo) } }
            : {}),
        }),
    });
  };
  const pause = pauseMatter(matter);
  const resume = resumeMatter(matter);
  const end = endMatter(matter);
  return {
    busy: mutation.isPending,
    pause: pause && (() => run(pause, t("following.pausedDone"))),
    resume: resume && (() => run(resume, t("following.resumedDone"))),
    end: end && {
      /** It deletes a routine, which nothing takes back, so the person is asked first. */
      asks: end.undo === null,
      run: () => run(end, t("following.endedDone")),
    },
  };
}
