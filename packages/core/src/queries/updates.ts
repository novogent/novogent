import type { NovogentUpdates } from "@novogent/api/schemas/updates";
import { pickLanguage, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";

import { dateFormat } from "../reader-clock.ts";
import { useApi } from "./api.ts";
import { useAccessStatus } from "./settings.ts";

// Novogent's own updates, which the company's owner sees, puts off and installs.

/** While an update runs the server goes away and comes back, so the page keeps asking. */
const RUNNING_MS = 3_000;
const RESTING_MS = 60_000;
/** The server itself looks for a release every six hours. */
const READ_EVERY_MS = 15 * 60_000;

/** A day and an hour in the reader's zone ("Thu, Dec 24, 5:00 PM"). */
function useMoment() {
  const { i18n } = useTranslation();
  return useMemo(() => {
    const format = dateFormat(i18n.language, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
    return (at: number) => format.format(new Date(at));
  }, [i18n.language]);
}

/** The owner's four presses; each answers the page's next state. */
function useUpdateActions() {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const key = orpc.updates.state.queryKey();
  const kept = (next: NovogentUpdates) => queryClient.setQueryData(key, next);
  const failed = (text: string) => () => {
    tell({ tone: "error", text });
    void queryClient.invalidateQueries({ queryKey: key });
  };
  const refused = failed(t("settings.updates.failedAction"));
  return {
    check: useMutation(
      orpc.updates.check.mutationOptions({
        onSuccess: kept,
        onError: failed(t("settings.updates.checkFailed")),
      }),
    ),
    postpone: useMutation(
      orpc.updates.postpone.mutationOptions({ onSuccess: kept, onError: refused }),
    ),
    install: useMutation(
      orpc.updates.install.mutationOptions({ onSuccess: kept, onError: refused }),
    ),
    setAutomatic: useMutation(
      orpc.updates.setAutomatic.mutationOptions({
        onSuccess: kept,
        onError: failed(t("settings.updates.automaticFailed")),
      }),
    ),
  };
}

export type UpdateActions = ReturnType<typeof useUpdateActions>;
export type WaitingUpdate = NonNullable<NovogentUpdates["waiting"]>;

/** What the waiting release changes and when it installs, in words. */
export function useWaitingWords(waiting: WaitingUpdate, way: NovogentUpdates["way"]) {
  const { t, i18n } = useTranslation();
  const moment = useMoment();
  const { hold, from, latest } = waiting;
  return {
    title: t("settings.updates.waitingTitle", { version: waiting.version }),
    urgency: t(`settings.updates.urgency.${waiting.urgency}`),
    notes: pickLanguage([i18n.language]) === "tr" ? waiting.notes.tr : waiting.notes.en,
    when:
      hold === "way"
        ? way === "here"
          ? null
          : t(`settings.updates.way.${way}`)
        : hold
          ? t(`settings.updates.hold.${hold}`, { hermes: waiting.minHermes })
          : from !== null && latest !== null
            ? t(`settings.updates.${waiting.postponed ? "postponed" : "when"}`, {
                from: moment(from),
                latest: moment(latest),
              })
            : null,
  };
}

/** Which Novogent runs, whether a newer one waits, and how the last update went. */
export function useNovogentUpdate() {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const moment = useMoment();
  const queryClient = useQueryClient();
  const actions = useUpdateActions();
  const state = useQuery({
    ...orpc.updates.state.queryOptions(),
    meta: { ownErrorState: true },
    refetchInterval: (query) => (query.state.data?.running ? RUNNING_MS : RESTING_MS),
  });
  const found = state.data;
  const version = found?.version;
  const shown = useRef(version);
  useEffect(() => {
    // Everything else on the screen still comes from the version that just went away.
    if (shown.current && version && shown.current !== version) void queryClient.invalidateQueries();
    shown.current = version;
  }, [queryClient, version]);

  const checks = found?.setUp && found.way !== "development" && found.way !== "workspace";
  const last = found?.last;
  return {
    state,
    actions,
    /** This server looks for releases itself. */
    checks: checks === true,
    automatic: actions.setAutomatic.isPending
      ? actions.setAutomatic.variables.on
      : (found?.automatic ?? false),
    status:
      !found || !checks
        ? undefined
        : actions.check.isPending
          ? t("settings.updates.checking")
          : found.checkedAt === null
            ? t("settings.updates.neverChecked")
            : found.problem
              ? t(`settings.updates.problem.${found.problem}`)
              : t(`settings.updates.${found.waiting ? "checkedWaiting" : "checked"}`, {
                  time: moment(found.checkedAt),
                }),
    /** How the last update ended, once none runs. */
    last:
      !last || found.running
        ? null
        : last.problem
          ? t("settings.updates.lastFailed", {
              version: last.version,
              time: moment(last.at),
              why: t(`settings.updates.why.${last.problem}`),
            })
          : t("settings.updates.lastDone", { version: last.version, time: moment(last.at) }),
  };
}

/** Why a security update does not install itself and only a person gets it done, or null. */
function needOf({ waiting, running, way }: NovogentUpdates) {
  if (!waiting || running || waiting.urgency === "ordinary") return null;
  // Whoever went back from a release chose that.
  if (!waiting.hold || waiting.hold === "ordinary" || waiting.hold === "takenBack") return null;
  if (waiting.hold !== "way") return waiting.hold;
  return way === "container" || way === "noService" ? way : null;
}

/** What waits for this server, read now and then for the company's owners; undefined for others. */
export function useOwnersUpdate(): NovogentUpdates | undefined {
  const { orpc } = useApi();
  const { owner } = useAccessStatus();
  return useQuery({
    ...orpc.updates.state.queryOptions(),
    enabled: owner,
    refetchInterval: READ_EVERY_MS,
    meta: { ownErrorState: true },
  }).data;
}

/** The security update that waits for a person; null for everyone but the company's owners. */
export function useSecurityUpdate() {
  const { t } = useTranslation();
  const data = useOwnersUpdate();
  const need = data && needOf(data);
  if (!need || !data.waiting) return null;
  const { waiting } = data;
  return {
    need,
    title: t("settings.updates.tell.needsTitle", { version: waiting.version }),
    urgency: t(`settings.updates.urgency.${waiting.urgency}`),
    body:
      need === "failed"
        ? t("settings.updates.hold.failed")
        : t(`settings.updates.tell.needs.${need}`, { hermes: waiting.minHermes }),
  };
}
