import type { CompanySummary, PlanView, TemplateCatalogView } from "@novogent/api/schemas/plans";
import { useLanguage, useTranslation } from "@novogent/i18n";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import { useApi } from "./api.ts";

/** Every ready-made company and Bot in the person's language; they change only with the server. */
export function useTemplateCatalog(): UseQueryResult<TemplateCatalogView> {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.templates.catalog.queryOptions({ input: { language: useLanguage() } }),
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
}

/** One ready-made company read whole, as the plan it would start from. */
export function useCompanyTemplate(id: string): UseQueryResult<PlanView> {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.templates.company.queryOptions({ input: { id, language: useLanguage() } }),
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
}

/** Who starts in a ready-made company, and the line that counts them and who joins later. */
export function useTemplateTeam(): (company: CompanySummary) => {
  team: CompanySummary["bots"];
  line: string;
} {
  const { t } = useTranslation();
  return ({ bots }) => {
    const team = bots.filter((bot) => bot.start === "now");
    const later = bots.length - team.length;
    return {
      team,
      line: [
        team.length ? t("plan.templates.team", { count: team.length }) : t("plan.templates.solo"),
        later > 0 ? t("plan.templates.later", { count: later }) : null,
      ]
        .filter(Boolean)
        .join(" · "),
    };
  };
}
