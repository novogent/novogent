import type { DecisionView } from "@novogent/api/schemas/company";
import type { RuleView } from "@novogent/api/schemas/rules";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import { memberOf } from "../index.ts";
import { useApi } from "./api.ts";
import { ruleChange, type NameOfBot } from "./decisions.ts";

/** A team by its lead's name: a Bot's from `botName`, a person's from the rules' own list. */
export function useTeamNameOf(botName: NameOfBot): (lead: string) => string {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const rules = useQuery({ ...orpc.rules.list.queryOptions(), meta: { ownErrorState: true } });
  return (lead) => {
    const parts = memberOf(lead);
    const known = rules.data?.teams.find((team) => team.lead === lead)?.name;
    return t("rules.scope.teamOf", {
      name: parts?.kind === "bot" ? botName(parts.ref) : (known ?? t("rules.someone")),
    });
  };
}

/** Whom a rule is for, as its lists, its sheet and its decision name it. */
export function useRulePlaceOf(
  botName: NameOfBot,
): (rule: Pick<RuleView, "scope" | "team" | "bot">) => string {
  const { t } = useTranslation();
  const teamName = useTeamNameOf(botName);
  return ({ scope, team, bot }) =>
    scope === "team" && team
      ? teamName(team)
      : scope === "bot" && bot
        ? t("rules.scope.onlyBot", { name: botName(bot) })
        : t(`rules.scope.${scope}`);
}

/**
 * A changed or proposed rule as whoever answers for it reads it: whom it is for, and the text after
 * and before. Null for a decision about something else.
 */
export function useRuleChangeText(view: Pick<DecisionView, "kind" | "data">, botName: NameOfBot) {
  const { t } = useTranslation();
  const placeOf = useRulePlaceOf(botName);
  const change = ruleChange(view);
  if (!change) return null;
  const { proposed } = change;
  return {
    kind: change.kind,
    place:
      change.scope === "company"
        ? t("rules.decision.everyone")
        : change.scope === "person"
          ? t("rules.decision.onlyYou")
          : placeOf(change),
    sides: [
      {
        side: "after" as const,
        label: t(proposed ? "rules.decision.suggestion" : "rules.decision.after"),
        text: change.after,
      },
      {
        side: "before" as const,
        label: t(proposed ? "rules.decision.current" : "rules.decision.before"),
        text: change.before,
      },
    ],
  };
}
