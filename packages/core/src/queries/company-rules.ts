import type { Rules, RuleView } from "@novogent/api/schemas/rules";
import { useTranslation } from "@novogent/i18n";

/**
 * The working rules by whom they are for, in the order in which they hold when two conflict, which
 * the last group's footer explains. `placeOf` names whom a Bot's or a team's rule is for.
 */
export function useRuleGroups(data: Rules, placeOf: (rule: RuleView) => string) {
  const { t } = useTranslation();
  const groups = (["person", "bot", "team", "company"] as const).flatMap((scope) => {
    const rules = data.rules.filter((rule) => rule.scope === scope);
    return [...new Set(rules.map(placeOf))].map((title) => ({
      key: `${scope}:${title}`,
      scope,
      title: scope === "person" || scope === "company" ? t(`rules.groups.${scope}`) : title,
      rules: rules.filter((rule) => placeOf(rule) === title),
    }));
  });
  return groups.map(({ key, scope, title, rules }, index) => ({
    key,
    title,
    rules,
    footer:
      groups.length > 1 && index === groups.length - 1
        ? t("rules.groups.order")
        : scope === "person"
          ? t("rules.groups.personFooter")
          : undefined,
  }));
}
