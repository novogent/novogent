import type { DecisionView } from "@novogent/api/schemas/company";
import { ruleChangeSchema, type RuleView } from "@novogent/api/schemas/rules";
import { memberOf } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";

import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

/** What a decision about a changed working rule shows; null for every other kind. */
export function ruleChange(view: Pick<DecisionView, "kind" | "data">) {
  if (view.kind !== "rule") return null;
  const { data } = ruleChangeSchema.safeParse(view.data);
  if (!data) return null;
  const { before, after, proposed } = data;
  const kind = proposed
    ? before === null
      ? "proposed"
      : after === null
        ? "proposedRemoval"
        : "proposedChange"
    : before === null
      ? "added"
      : after === null
        ? "removed"
        : "changed";
  return { ...data, kind } as const;
}

/** A team by its lead's name: a Bot's from the roster, a person's from the rules' own list. */
export function useTeamName() {
  const { t } = useTranslation();
  const botName = useBotNames();
  const rules = useQuery({ ...orpc.rules.list.queryOptions(), meta: { ownErrorState: true } });
  return (lead: string) => {
    const parts = memberOf(lead);
    const known = rules.data?.teams.find((team) => team.lead === lead)?.name;
    return t("rules.scope.teamOf", {
      name: parts?.kind === "bot" ? botName(parts.ref) : (known ?? t("rules.someone")),
    });
  };
}

/** Whom a rule is for, as its lists, its sheet and its decision name it. */
export function useRulePlace() {
  const { t } = useTranslation();
  const botName = useBotNames();
  const teamName = useTeamName();
  return ({ scope, team, bot }: Pick<RuleView, "scope" | "team" | "bot">) =>
    scope === "team" && team
      ? teamName(team)
      : scope === "bot" && bot
        ? t("rules.scope.onlyBot", { name: botName(bot) })
        : t(`rules.scope.${scope}`);
}

/** Who brought a rule's decision: whoever asked for the change, or the Bot that proposes it. */
export function ruleAsker(
  view: Pick<DecisionView, "kind" | "data" | "bot">,
  botName: (id: string) => string,
): string | null {
  const change = ruleChange(view);
  if (!change) return null;
  return change.proposed && view.bot ? botName(view.bot) : change.askedBy;
}

/** A changed or proposed rule as whoever answers for it reads it: whom it is for and both texts. */
export function RuleChangeText({ view, className }: { view: DecisionView; className?: string }) {
  const { t } = useTranslation();
  const placeOf = useRulePlace();
  const change = ruleChange(view);
  if (!change) return null;
  const sides = [
    ["after", change.after],
    ["before", change.before],
  ] as const;
  return (
    <div className={cn("flex flex-col gap-2", className)} data-rule-change={change.kind}>
      <p className="text-footnote text-ink-2">
        {change.scope === "company"
          ? t("rules.decision.everyone")
          : change.scope === "person"
            ? t("rules.decision.onlyYou")
            : placeOf(change)}
      </p>
      <dl className="rounded-2xl bg-fill-1 px-4 py-0.5">
        {sides.map(([side, text]) => (
          <div
            key={side}
            data-side={side}
            className="py-2.5 not-first:border-t not-first:border-line"
          >
            <dt className="text-caption text-ink-2 compact:text-footnote">
              {t(
                change.proposed
                  ? side === "after"
                    ? "rules.decision.suggestion"
                    : "rules.decision.current"
                  : `rules.decision.${side}`,
              )}
            </dt>
            <dd
              className={cn(
                "mt-0.5 max-h-72 overflow-y-auto text-subhead whitespace-pre-wrap text-pretty break-words select-text",
                side === "before" && "text-ink-2",
              )}
            >
              {text ? (
                <>
                  <span className="block font-medium">{text.title}</span>
                  {text.readWhen ? (
                    <span className="block text-footnote text-ink-2">
                      {t("rules.decision.readWhen", { when: text.readWhen })}
                    </span>
                  ) : null}
                  {text.text}
                </>
              ) : (
                t("rules.decision.none")
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
