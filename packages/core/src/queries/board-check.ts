import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import { teamOf } from "../index.ts";
import { useApi } from "./api.ts";
import { errorCodeOf } from "./error-key.ts";

/** The Bot that leads the one who does the work, offered first as the one to check it. */
export function useProposedChecker(bots: readonly Bot[], maker: string): Bot | null {
  const { orpc } = useApi();
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const { lead } = teamOf(chart.data?.members ?? [], maker);
  return (lead?.kind === "bot" && bots.find((bot) => bot.id === lead.ref)) || null;
}

const CHECK_PROBLEMS = {
  CHECK_SELF: "self",
  CHECK_ELSEWHERE: "elsewhere",
  CHECK_LINES: "lines",
} as const;

/** Why the named Bot cannot check the card, in the reader's words; null for any other refusal. */
export function useCheckProblem(): (error: unknown) => string | null {
  const { t } = useTranslation();
  return (error) => {
    const code = errorCodeOf(error);
    const problem = Object.entries(CHECK_PROBLEMS).find(([each]) => each === code)?.[1];
    return problem ? t(`board.check.${problem}`) : null;
  };
}
