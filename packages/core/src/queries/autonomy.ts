import {
  AUTONOMY_LEVELS,
  type AutonomyLevel,
  type AutonomyScope,
} from "@novogent/api/schemas/autonomy";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import type { PolicyChoice } from "./policy.ts";

const COMPANY: AutonomyScope = { botId: null, team: null };
/** The choice of having no level of its own. */
const INHERIT = "inherit";

/** How far a Bot, a team or the company decides alone. A choice holds as soon as it is made. */
export function useAutonomy(scope: AutonomyScope, enabled = true) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const options = orpc.company.autonomy.queryOptions({ input: scope });
  const read = useQuery({ ...options, enabled, meta: { ownErrorState: true } });
  const set = useMutation({
    mutationFn: (level: AutonomyLevel | null) => client.company.setAutonomy({ scope, level }),
    onSuccess: (saved) => {
      queryClient.setQueryData(options.queryKey, saved);
      // Whoever goes by this one has another level now.
      void queryClient.invalidateQueries({ queryKey: orpc.company.autonomy.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
    },
    onError: () => tell({ tone: "error", text: t("company.autonomy.failed") }),
  });
  // The pressed choice shows at once and goes back when the server refuses it.
  const own = set.isPending ? set.variables : (read.data?.own ?? null);
  const inherited = read.data?.inherited ?? "standard";
  const levels = AUTONOMY_LEVELS.map((level) => ({
    value: level,
    label: t(`company.autonomy.${level}`),
    name: t(`company.autonomy.${level}Name`),
  }));
  return {
    ready: read.isSuccess,
    value: own ?? INHERIT,
    options: [
      {
        value: INHERIT,
        label: t("company.autonomy.inheritNow", { level: t(`company.autonomy.${inherited}`) }),
      },
      ...levels,
    ],
    levels,
    effective: own ?? inherited,
    hint: t(`company.autonomy.${own ?? inherited}Footer`),
    choose: (value: string) => set.mutate(AUTONOMY_LEVELS.find((level) => level === value) ?? null),
  };
}

/** The company's level as the policy page shows its other few-way choices. */
export function useCompanyAutonomy(): PolicyChoice & { ready: boolean } {
  const { t } = useTranslation();
  const { ready, levels, effective, hint, choose } = useAutonomy(COMPANY);
  return {
    ready,
    id: "policy-autonomy",
    title: t("company.autonomy.title"),
    question: t("company.autonomy.question"),
    value: effective,
    options: levels,
    onChange: choose,
    footer: hint,
  };
}
