import { companyMain } from "@novogent/api/schemas/bot-id";
import type { Bot } from "@novogent/api/schemas/bots";
import type { ConfigIssues } from "@novogent/api/schemas/health";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { MarkMessage } from "../react/use-bot-chat.ts";
import { useApi } from "./api.ts";
import { useStartedTopic } from "./ready-jobs.ts";

type Problem = ConfigIssues["issues"][number];

const none = (value: unknown) => value === null || value === "";

/** What a settings problem says in the reader's language, and what its repair changes. */
export function useProblemWords() {
  const { t, i18n } = useTranslation();
  const shown = (value: Problem["now"]): string => {
    if (Array.isArray(value)) return joinList(value.map(String), i18n.language);
    return typeof value === "string" ? value : JSON.stringify(value);
  };
  return (problem: Problem): { what: string; repair: string | null } => {
    const { kind, fixable } = problem;
    const words = {
      setting: problem.key ?? "",
      now: shown(problem.now),
      next: shown(problem.next),
    };
    const what = () => {
      if (kind === "misplaced" && !none(problem.now) && !none(problem.next))
        return fixable ? "twice" : "differs";
      // Without a value to show, only the setting is named.
      if ((kind === "value" || kind === "timezone" || kind === "list") && none(problem.now))
        return "hidden";
      return kind;
    };
    const repair = () => {
      if (kind === "list") return "list";
      if (kind === "misplaced") return "twice";
      if (kind === "timezone" && none(problem.next)) return "timezone";
      return none(problem.next) || problem.next === false ? "cleared" : "usual";
    };
    return {
      what: t(`settings.problems.what.${what()}`, words),
      repair: fixable ? t(`settings.problems.repair.${repair()}`, words) : null,
    };
  };
}

/**
 * The one action of each settings problem: its certain repair, with Undo, or a new topic in which the
 * company's main Bot looks at it. `mainOut` says the main Bot can't be asked.
 */
export function useProblemActions({
  home,
  bots,
  issues,
  nameOf,
  mark,
  open,
}: {
  home: string;
  /** Every Bot of the company, whichever computer it is on. */
  bots: readonly Bot[];
  issues: readonly Problem[];
  nameOf: (botId: string) => string;
  mark: MarkMessage;
  open: (place: { botId: string; topic: string }) => void;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [unsent, setUnsent] = useState(false);
  const main = companyMain(bots);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: orpc.settings.configIssues.key() });

  const undo = useMutation({
    mutationFn: (entry: string) => client.company.undo({ id: entry }),
    onSuccess: () => tell({ text: t("company.changes.undoneHermesSettingToast") }),
    onError: () => tell({ tone: "error", text: t("settings.problems.undoFailed") }),
    onSettled: refresh,
  });
  const fix = useMutation({
    mutationFn: ({ botId, id }: Problem) => client.settings.fixProblem({ botId, id }),
    onSuccess: ({ entry, left }, { botId, id }) => {
      queryClient.setQueryData(orpc.settings.configIssues.queryKey({ input: { home } }), left);
      const stays = left.issues.some((issue) => issue.botId === botId && issue.id === id);
      tell({
        tone: stays ? "error" : "success",
        text: t(stays ? "settings.problems.stays" : "settings.problems.fixed", {
          name: nameOf(botId),
        }),
        ...(entry
          ? { action: { label: t("company.policy.undo"), onPress: () => undo.mutate(entry) } }
          : {}),
      });
    },
    onError: () => {
      tell({ tone: "error", text: t("settings.problems.fixFailed") });
      void refresh();
    },
  });

  const chat = useStartedTopic({ mark, open });
  const [asked, setAsked] = useState<Problem | null>(null);
  const ask = (problem: Problem) => {
    if (!main) return;
    setAsked(problem);
    chat.send(
      {
        botId: main.id,
        text: t("settings.problems.message", { name: nameOf(problem.botId) }),
        quoted: [problem.message, problem.hint].filter(Boolean).join("\n"),
      },
      {
        onSuccess: () => {
          setUnsent(false);
          void refresh();
        },
        onError: () => setUnsent(true),
      },
    );
  };
  const unreadable = issues.some(
    (issue) => issue.botId === main?.id && issue.kind === "unreadable",
  );
  return {
    mainName: main?.name ?? "",
    mainOut: !main || unreadable || unsent,
    fix: (problem: Problem) => fix.mutate(problem),
    fixing: fix.isPending ? fix.variables : null,
    ask,
    asking: chat.busy ? asked : null,
  };
}
