import {
  TRUST_LEFT_DAYS,
  TRUST_RATE_MIN,
  type SendCount,
  type SendSuggestion,
  type SendTrust,
} from "@novogent/api/schemas/send-trust";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import { refreshDecisionLists } from "./company-live.ts";
import { useSendWays, type NameOfBot } from "./decisions.ts";

const NONE: SendTrust = { counts: [], suggestions: [] };

/** What people did with the held drafts of the Bots that are still here; empty for all but owners. */
export function useSendTrust(): SendTrust {
  const { orpc } = useApi();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const trust = useQuery({
    ...orpc.company.sendTrust.queryOptions(),
    enabled: access.data?.superadmin === true,
    meta: { ownErrorState: true },
  });
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  if (!trust.data || !bots.data) return NONE;
  const here = new Set(bots.data.map(({ id }) => id));
  return {
    counts: trust.data.counts.filter(({ botId }) => here.has(botId)),
    suggestions: trust.data.suggestions.filter(({ botId }) => here.has(botId)),
  };
}

/** One Bot's drafts of one way in words: what people did with them, and the share once it says something. */
export function useSendCountWords(botName: NameOfBot) {
  const { t } = useTranslation();
  const waysText = useSendWays();
  return (each: SendCount) => {
    const decided = each.unchanged + each.changed + each.cancelled;
    const parts = [
      t("company.policy.sends.counts.unchanged", { count: each.unchanged }),
      t("company.policy.sends.counts.changed", { count: each.changed }),
      t("company.policy.sends.counts.cancelled", { count: each.cancelled }),
      ...(each.waiting > 0
        ? [t("company.policy.sends.counts.waiting", { count: each.waiting })]
        : []),
    ];
    return {
      bot: botName(each.botId),
      way: waysText([each.way]),
      line: parts.join(" · "),
      /** The percent sent unchanged; null while too few were decided to say. */
      share: decided >= TRUST_RATE_MIN ? Math.floor((each.unchanged / decided) * 100) : null,
    };
  };
}

/** One suggestion in words, with the owner's yes and the no that keeps it away for a while. */
export function useSendSuggestion(suggestion: SendSuggestion, botName: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const waysText = useSendWays();
  const { kind, botId, way, unchanged, of } = suggestion;
  const answer = useMutation(
    orpc.company.answerSendTrust.mutationOptions({
      onSuccess: (trust, { yes }) => {
        queryClient.setQueryData(orpc.company.sendTrust.queryKey(), trust);
        refreshDecisionLists(orpc, queryClient);
        tell({
          text: yes
            ? t(`shell.forYou.sendTrust.${kind}.done`, { bot: botName })
            : t("shell.forYou.sendTrust.left", { count: TRUST_LEFT_DAYS }),
        });
      },
      onError: (error) => {
        void queryClient.invalidateQueries({ queryKey: orpc.company.sendTrust.key() });
        const over = error instanceof ORPCError && error.code === "NOT_FOUND";
        tell({
          ...(over ? {} : { tone: "error" as const }),
          text: t(over ? "shell.forYou.sendTrust.over" : "shell.forYou.sendTrust.failed"),
        });
      },
    }),
  );
  const values = { bot: botName, way: waysText([way]), unchanged, of };
  return {
    title: t(`shell.forYou.sendTrust.${kind}.title`, values),
    line: t(`shell.forYou.sendTrust.${kind}.line`, values),
    yes: t(`shell.forYou.sendTrust.${kind}.yes`),
    no: t("shell.forYou.sendTrust.no"),
    busy: answer.isPending,
    answer: (yes: boolean) => answer.mutate({ kind, botId, way, yes }),
  };
}
