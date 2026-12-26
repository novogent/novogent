import type { Repair, RoutineWait } from "@novogent/api/schemas/repairs";
import type { Routine } from "@novogent/api/schemas/routines";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  connectionName,
  dateFormat,
  type HostedAttempt,
  isSecureReturn,
  type NoteTranslate,
  readerZone,
  repairTitle,
  repairWaits,
  signInFailureKey,
  type SignInWindow,
  untilTime,
  useConnect,
  useHostedSignIn,
} from "../index.ts";
import { useApi } from "./api.ts";
import { isSigningIn } from "./connections.ts";
import { HOSTED_REFUSED } from "./hosted-apps.ts";
import { useAccessStatus } from "./settings.ts";
import { useRoutineWords } from "./routines.ts";

const NONE: Repair[] = [];

/** What waits for this owner to put it right, oldest first; empty for anyone else. */
export function useRepairs(): { repairs: Repair[]; unread: boolean; reread: () => void } {
  const { orpc } = useApi();
  const { owner } = useAccessStatus();
  const list = useQuery({
    ...orpc.repairs.list.queryOptions(),
    enabled: owner,
    meta: { ownErrorState: true },
  });
  return {
    repairs: list.data ?? NONE,
    unread: list.isError,
    reread: () => void list.refetch(),
  };
}

/** What is wrong, in one line, for a repair that is not made yet. */
export function useRepairTitle(repair: Repair): string {
  const { t } = useTranslation();
  return repairTitle(repair, (key, values) => t(key, values ?? {}));
}

/** One repair in words, with its check, its sign-in and the end of its offer. */
export function useWaitingRepair(
  repair: Repair,
  {
    returnOrigin,
    openWindow,
  }: {
    /** The web origin a sign-in returns to. */
    returnOrigin: string;
    /** Makes the place a sign-in shows in, inside the press that starts it. */
    openWindow: (title: string) => SignInWindow;
  },
) {
  const { t, i18n } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { moment } = useRoutineWords();
  const { id, botId, name, cause, cards, askedAt } = repair;
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.repairs.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.connections.key() });
  };
  const check = useMutation(
    orpc.repairs.checkAgain.mutationOptions({
      onSuccess: ({ state }) =>
        tell({
          tone: state === "works" ? "success" : "error",
          text: t(`shell.forYou.repair.check.${state}`),
        }),
      onError: () => tell({ tone: "error", text: t("shell.forYou.repair.check.unknown") }),
      onSettled: refresh,
    }),
  );
  const dismiss = useMutation(
    orpc.repairs.dismiss.mutationOptions({
      onError: () => tell({ tone: "error", text: t("shell.forYou.repair.notDismissed") }),
      onSettled: refresh,
    }),
  );
  const flow = useConnect({ client, botId, returnOrigin, onChange: refresh });
  const attempt = flow.attempts[name];
  const service = connectionName(name);
  const opening = () => openWindow(t("connections.detail.opening", { service }));
  const app = useHostedSignIn({ client, botId, app: repair.app?.slug ?? "", onChange: refresh });
  const appSignIn = appSignInOf(app, repair, opening, (key) => t(key, { service }));
  const signsIn = repair.kind === "connection" && cause === "signIn";
  const say: NoteTranslate = (key, values) => t(key, values ?? {});
  const lines = repair.fixed
    ? [t("shell.forYou.repair.failedOver")]
    : [
        repair.endsAt
          ? t("shell.forYou.repair.endsOn", {
              date: dateFormat(i18n.language, {
                weekday: "long",
                day: "numeric",
                month: "long",
              }).format(new Date(repair.endsAt)),
            })
          : "",
        repairWaits(
          repair.routines.map((routine) => routine.name),
          say,
          (names) => joinList(names, i18n.language),
        ),
        cards > 0 ? t("shell.forYou.repair.cards", { count: cards }) : "",
        repair.covered ? t("shell.forYou.repair.covered") : "",
      ].filter(Boolean);
  return {
    title: repair.fixed
      ? name
        ? t("shell.forYou.repair.works", { name: repairName(repair) })
        : t("shell.forYou.repair.worksAccount")
      : repairTitle(repair, say),
    lines,
    asked:
      repair.fixed || askedAt === null
        ? null
        : t("shell.forYou.repair.asked", { when: moment(askedAt) }),
    /** The sign-in of a connection or an app; null where an owner puts it right on another page. */
    signIn:
      appSignIn ??
      (signsIn
        ? {
            busy: isSigningIn(attempt) && attempt?.phase !== "blocked",
            /** Why the last try did not finish, or that the browser has to be asked again. */
            said:
              attempt?.phase === "failed"
                ? t(signInFailureKey(attempt.reason, isSecureReturn(new URL(returnOrigin))), {
                    service,
                  })
                : attempt?.phase === "signing-in"
                  ? t("connections.detail.signingIn", { service })
                  : attempt?.phase === "blocked"
                    ? t("connections.detail.blocked")
                    : null,
            start: () => {
              if (attempt?.phase === "blocked") flow.reopen(name, opening());
              else void flow.connect(name, opening());
            },
          }
        : null),
    checking: check.isPending,
    check: () => check.mutate({ id }),
    dismissing: dismiss.isPending,
    dismiss: () => dismiss.mutate({ id }),
  };
}

type AppWords =
  | "connections.apps.asking"
  | "connections.detail.signingIn"
  | "connections.detail.blocked"
  | "connections.apps.unknown"
  | "connections.apps.failed"
  | (typeof HOSTED_REFUSED)[keyof typeof HOSTED_REFUSED];

/** What a sign-in to an everyday app says while it goes on, and why it did not finish. */
function appSignInSays(attempt: HostedAttempt | null): AppWords | null {
  switch (attempt?.phase) {
    case "starting":
      return "connections.apps.asking";
    case "waiting":
      return "connections.detail.signingIn";
    case "blocked":
      return "connections.detail.blocked";
    case "unknown":
      return "connections.apps.unknown";
    case "failed":
      return "connections.apps.failed";
    case "refused":
      return HOSTED_REFUSED[attempt.reason];
    default:
      return null;
  }
}

/** The sign-in of the app's account that ended; null for any other repair. */
function appSignInOf(
  { attempt, start, reopen, check }: ReturnType<typeof useHostedSignIn>,
  { fixed, app }: Repair,
  opening: () => SignInWindow,
  say: (key: AppWords) => string,
) {
  const accountId = app?.accountId;
  if (fixed || !accountId) return null;
  const words = appSignInSays(attempt);
  return {
    busy:
      attempt?.phase === "starting" ||
      attempt?.phase === "waiting" ||
      (attempt?.phase === "unknown" && attempt.checking),
    said: words && say(words),
    start: () => {
      if (attempt?.phase === "blocked") reopen(opening());
      // It may have gone through, and a second sign-in would then be one too many.
      else if (attempt?.phase === "unknown") void check();
      else void start(opening(), { accountId });
    },
  };
}

const repairName = ({ kind, name }: Pick<Repair, "kind" | "name">) =>
  kind === "account" ? name : connectionName(name);

/** Why a routine waits, in a line for its row and with what happens next for its page. */
export function useRoutineWait() {
  const { t, i18n } = useTranslation();
  const until = (wait: RoutineWait) =>
    wait.until !== null && wait.until > Date.now()
      ? untilTime(wait.until, Date.now(), i18n.language)
      : null;
  const line = (wait: RoutineWait): string => {
    switch (wait.cause) {
      case "account":
        return wait.name
          ? t("routines.waits.account", { name: wait.name })
          : t("routines.waits.noAccount");
      case "connection":
        return t("routines.waits.connection", { name: connectionName(wait.name) });
      case "limit": {
        const when = until(wait);
        return when ? t("routines.waits.limit", { when }) : t("routines.waits.limitSoon");
      }
      case "allowance": {
        const when = until(wait);
        return when ? t("routines.waits.allowance", { when }) : t("routines.waits.allowanceSoon");
      }
      case "failures":
        return t("routines.waits.failures", { count: wait.times ?? 0 });
      case "unread": {
        const date = new Intl.DateTimeFormat(i18n.language, {
          day: "numeric",
          month: "long",
          timeZone: readerZone(),
        }).format(wait.since);
        return t(wait.until === null ? "routines.waits.unreadPaused" : "routines.waits.unread", {
          date,
        });
      }
    }
  };
  return {
    line,
    /** What ends the wait, and whether the run that was due still happens. */
    help: (wait: RoutineWait): string => {
      if (wait.cause === "failures") return t("routines.waits.failuresHelp");
      if (wait.cause === "unread") return t("routines.waits.unreadHelp");
      if (wait.dueAt !== null && wait.skip) return t("routines.waits.skipped");
      return t(`routines.waits.${wait.cause}Help`);
    },
    /** Whether the run that waits can be left out; one not due yet may still come at its own time. */
    skippable: (wait: RoutineWait): boolean =>
      wait.cause !== "failures" &&
      wait.cause !== "unread" &&
      wait.dueAt !== null &&
      (wait.cause === "limit" || wait.dueAt <= Date.now()),
  };
}

/** Leaves the run that waits out, or takes that back. */
export function useSkipWaiting() {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const skip = useMutation(
    orpc.routines.skipWaiting.mutationOptions({
      onError: () => tell({ tone: "error", text: t("routines.toggleFailed") }),
      onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.routines.key() }),
    }),
  );
  return {
    pending: (routine: Pick<Routine, "id" | "botId">) =>
      skip.isPending &&
      skip.variables?.routineId === routine.id &&
      skip.variables.botId === routine.botId,
    set: ({ botId, id }: Pick<Routine, "id" | "botId">, out: boolean) =>
      skip.mutate({ botId, routineId: id, skip: out }),
  };
}

/** The Bot's routines whose run waits for the plan's limit, in the order they were due. */
export function useLimitedRoutines(botId: string, enabled: boolean): Routine[] {
  const { orpc } = useApi();
  const list = useQuery({
    ...orpc.routines.list.queryOptions({ input: { botId } }),
    enabled,
    meta: { ownErrorState: true },
  });
  return (list.data?.routines ?? [])
    .filter((routine) => routine.waits?.cause === "limit")
    .sort((a, b) => (a.waits?.dueAt ?? 0) - (b.waits?.dueAt ?? 0));
}
