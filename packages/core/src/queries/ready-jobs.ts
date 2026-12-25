import type { Routine } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import {
  asQuote,
  jobRoutine,
  jobState,
  LOOK_HOURS,
  READY_JOBS,
  type JobState,
  type ReadyJob,
  type SetUpJob,
} from "../index.ts";
import type { MarkMessage } from "../react/use-bot-chat.ts";
import { useApi } from "./api.ts";
import { useCompanyZone } from "./clock.ts";
import { useRoutineTrial } from "./routine-trials.ts";
import { useEveryRoutine, useFailureText } from "./routines.ts";
import { useRefreshTopics } from "./topics.ts";

/** Connections are looked at again this long after they were read, as a list is opened again. */
const ACCOUNTS_STALE_MS = 60_000;

export interface ListedJob {
  key: ReadyJob;
  /** Null until the accounts were read. */
  state: JobState | null;
  /** The routines that do it already; a look only as the reader's own. */
  done: { botId: string; routineId: string }[];
}

/** The ready jobs with what each still needs for this person. */
export function useReadyJobs() {
  const { orpc } = useApi();
  const accounts = useQuery({
    ...orpc.routines.readyAccounts.queryOptions(),
    staleTime: ACCOUNTS_STALE_MS,
    meta: { ownErrorState: true },
  });
  const all = useEveryRoutine();
  const { look } = useLook();
  const jobs = READY_JOBS.map((key): ListedJob => ({
    key,
    state: accounts.data ? jobState(key, accounts.data) : null,
    done:
      key === "look"
        ? look
          ? [{ botId: look.botId, routineId: look.routineId }]
          : []
        : (all.data?.routines ?? [])
            .filter(({ job }) => job === key)
            .map(({ botId, id }) => ({ botId, routineId: id })),
  }));
  return {
    jobs,
    pending: accounts.isPending,
    // What was read stays when reading it again fails.
    failed: accounts.isLoadingError,
    retry: () => void accounts.refetch(),
  };
}

/**
 * Sets a ready job up: the routine is made turned off, tried once, and turned on when the person
 * keeps what it found. One whose first run failed, or that they leave, is deleted again.
 */
export function useJobSetup() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const timezone = useCompanyZone();
  const [made, setMade] = useState<Routine | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
  const drop = ({ botId, id }: Routine) =>
    client.routines
      .remove({ botId, routineId: id })
      .catch(() => tell({ tone: "error", text: t("readyJobs.setup.dropFailed") }))
      .finally(refresh);
  const start = useMutation({
    mutationFn: async (given: { job: SetUpJob; botId: string; name: string; answer: number }) => {
      const { job, answer, ...rest } = given;
      const routine = await client.routines.create(jobRoutine(job, answer, { ...rest, timezone }));
      const ref = { botId: routine.botId, routineId: routine.id };
      try {
        const off = await client.routines.setOn({ ...ref, on: false });
        await client.routines.startTrial(ref);
        return off;
      } catch (error) {
        await client.routines.remove(ref).catch(() => undefined);
        throw error;
      }
    },
    onMutate: () => setFailure(null),
    onSuccess: setMade,
    onError: (error) => setFailure(failureText(error, t("readyJobs.setup.failed"))),
    onSettled: refresh,
  });
  const keep = useMutation({
    mutationFn: async ({ botId, id }: Routine) => {
      const ref = { botId, routineId: id };
      await client.routines.setOn({ ...ref, on: true });
      // What the trial found was read here; a trial that stays is only one more thing to put away.
      await client.routines.endTrial(ref).catch(() => undefined);
    },
    onError: (error) =>
      tell({ tone: "error", text: failureText(error, t("routines.toggleFailed")) }),
    onSettled: refresh,
  });
  return {
    made,
    failure,
    starting: start.isPending,
    start: start.mutate,
    keeping: keep.isPending,
    /** Turns it on; `then` runs once it is on. */
    keep: (then: () => void) =>
      made &&
      keep.mutate(made, {
        onSuccess: () => {
          setMade(null);
          tell({ text: t("readyJobs.setup.on", { name: made.name }) });
          then();
        },
      }),
    /** Deletes what was made and not kept; `why` says so in the form. */
    leave: (why: string | null = null) => {
      setFailure(why);
      if (made) void drop(made);
      setMade(null);
    },
  };
}

/** How the first result of a job being set up came out; a failed one calls `onFailed` once. */
export function useJobResult(routine: Routine, onFailed: (reason: string) => void) {
  const { t } = useTranslation();
  const trying = useRoutineTrial(routine);
  const told = useRef(false);
  const { trial } = trying;
  const failed = trial?.status === "failed";
  const reason = trial?.reason ?? null;
  useEffect(() => {
    if (!failed || told.current) return;
    told.current = true;
    onFailed(
      reason ? t("readyJobs.setup.triedReason", { reason }) : t("readyJobs.setup.triedFailed"),
    );
  });
  return { ...trying, running: !trial || trial.status === "running" };
}

/** The reader's look, what it and the morning brief left out, and starting or ending it. */
export function useLook() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const timezone = useCompanyZone();
  const list = useQuery({ ...orpc.looks.list.queryOptions(), meta: { ownErrorState: true } });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.looks.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.cards.list.key() });
  };
  const start = useMutation({
    mutationFn: ({ botId, times }: { botId: string; times: number }) =>
      client.looks.start({
        botId,
        name: t("readyJobs.jobs.look.name"),
        hours: LOOK_HOURS[times] ?? [],
        timezone,
      }),
    onSuccess: () => tell({ text: t("readyJobs.look.started") }),
    onError: (error) =>
      tell({ tone: "error", text: failureText(error, t("readyJobs.look.startFailed")) }),
    onSettled: refresh,
  });
  const stop = useMutation({
    mutationFn: () => client.looks.stop(),
    onSuccess: () => tell({ text: t("readyJobs.look.stopped") }),
    onError: () => tell({ tone: "error", text: t("readyJobs.look.stopFailed") }),
    onSettled: refresh,
  });
  const raise = useMutation({
    mutationFn: (id: string) => client.looks.raise({ id }),
    onSuccess: () => tell({ text: t("readyJobs.leftOut.raised") }),
    onError: () => tell({ tone: "error", text: t("readyJobs.leftOut.raiseFailed") }),
    onSettled: refresh,
  });
  return {
    look: list.data?.look ?? null,
    leftOut: list.data?.leftOut ?? [],
    starting: start.isPending,
    start: (given: { botId: string; times: number }, then: () => void) =>
      start.mutate(given, { onSuccess: then }),
    stopping: stop.isPending,
    stop: () => stop.mutate(),
    raising: raise.isPending ? raise.variables : null,
    raise: (id: string) => raise.mutate(id),
  };
}

/** Opens a new topic with a Bot that starts with a message; `quoted` is material the person handed in. */
export function useStartedTopic({
  mark,
  open,
}: {
  mark: MarkMessage;
  open: (place: { botId: string; topic: string }) => void;
}) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const refreshTopics = useRefreshTopics();
  const send = useMutation({
    mutationFn: async (given: { botId: string; text: string; quoted?: string }) => {
      const { botId, text, quoted } = given;
      const place = { botId, topic: (await client.topics.create({ botId })).id };
      await client.bots.send({
        ...place,
        text: quoted ? [text, asQuote(quoted)].join("\n\n") : text,
        ...(await mark(place)),
      });
      return place;
    },
    onSuccess: (place) => {
      void refreshTopics(place.botId);
      open(place);
    },
    onError: () => tell({ tone: "error", text: t("readyJobs.chatFailed") }),
  });
  return { busy: send.isPending, send: send.mutate };
}

/** The reader's page about how they write, with their yes to it. */
export function useWritingStyle() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const page = useQuery({ ...orpc.style.get.queryOptions(), meta: { ownErrorState: true } });
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.style.key() });
  const failed = () => tell({ tone: "error", text: t("readyJobs.style.failed") });
  const save = useMutation({
    mutationFn: (lines: string) => client.style.save({ lines }),
    onSuccess: () => tell({ text: t("readyJobs.style.saved") }),
    onError: failed,
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: () => client.style.remove(),
    onSuccess: () => tell({ text: t("readyJobs.style.removed") }),
    onError: failed,
    onSettled: refresh,
  });
  const allow = useMutation({
    mutationFn: () => client.style.allow(),
    onError: failed,
    onSettled: refresh,
  });
  return {
    pending: page.isPending,
    failed: page.isError,
    retry: () => void page.refetch(),
    style: page.data?.style ?? null,
    saving: save.isPending,
    save: save.mutate,
    removing: remove.isPending,
    remove: remove.mutate,
    allowing: allow.isPending,
    /** Keeps the yes, then `then` starts the learning. */
    allow: (then: () => void) => allow.mutate(undefined, { onSuccess: then }),
  };
}
