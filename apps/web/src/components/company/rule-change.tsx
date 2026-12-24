import type { DecisionView } from "@novogent/api/schemas/company";
import { useRuleChangeText, useRulePlaceOf, useTeamNameOf } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";

import { useBotNames } from "@/lib/use-bot-names";

/** A team by its lead's name. */
export const useTeamName = () => useTeamNameOf(useBotNames());

/** Whom a rule is for, as its lists, its sheet and its decision name it. */
export const useRulePlace = () => useRulePlaceOf(useBotNames());

/** A changed or proposed rule as whoever answers for it reads it: whom it is for and both texts. */
export function RuleChangeText({ view, className }: { view: DecisionView; className?: string }) {
  const { t } = useTranslation();
  const change = useRuleChangeText(view, useBotNames());
  if (!change) return null;
  return (
    <div className={cn("flex flex-col gap-2", className)} data-rule-change={change.kind}>
      <p className="text-footnote text-ink-2">{change.place}</p>
      <dl className="rounded-2xl bg-fill-1 px-4 py-0.5">
        {change.sides.map(({ side, label, text }) => (
          <div
            key={side}
            data-side={side}
            className="py-2.5 not-first:border-t not-first:border-line"
          >
            <dt className="text-caption text-ink-2 compact:text-footnote">{label}</dt>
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
