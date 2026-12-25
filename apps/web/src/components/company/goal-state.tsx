import type { GoalStanding } from "@novogent/api/schemas/goal-state";
import { useGoalWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";

const DOT = {
  onTrack: "bg-success",
  atRisk: "bg-warning",
  behind: "bg-danger",
  none: "border-[1.5px] border-ink-3",
} as const;

/** How a goal stands: a dot with its word, on a grey pill with `pill`, and whether its number is old. */
export function GoalStateMark({
  standing,
  pill = false,
  className,
}: {
  standing: GoalStanding;
  pill?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const words = useGoalWords();
  return (
    <span
      data-goal-state={standing.state ?? "none"}
      className={cn("inline-flex min-w-0 shrink-0 items-center gap-1.5", className)}
    >
      <span
        className={cn(
          "inline-flex items-center gap-1.25 text-caption compact:text-footnote",
          pill && "h-6 rounded-full bg-fill-1 px-2.25 font-medium compact:h-5.5 compact:px-2",
        )}
      >
        <span
          aria-hidden
          className={cn("size-1.75 shrink-0 rounded-full", DOT[standing.state ?? "none"])}
        />
        {words.state(standing)}
      </span>
      {standing.old ? (
        <span className="text-caption text-ink-2 compact:text-footnote">
          {t("company.goals.old")}
        </span>
      ) : null}
    </span>
  );
}
