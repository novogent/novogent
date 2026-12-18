import type { PlanItem } from "@novogent/api/schemas/chat";
import { useTranslation } from "@novogent/i18n";
import { Check, Circle, CircleDot, Minus } from "lucide-react";
import { memo } from "react";

/** The plan a Bot keeps for the turn; items tick off in place as Hermes reports them. */
export const PlanCard = memo(function PlanCard({ items }: { items: PlanItem[] }) {
  const { t } = useTranslation();
  const done = items.filter((item) => item.status === "completed").length;
  return (
    <section aria-label={t("chat.plan.title")} className="card p-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-subhead font-semibold">{t("chat.plan.title")}</h3>
        <span className="text-footnote text-ink-2 tabular-nums">
          {t("chat.plan.progress", { done, total: items.length })}
        </span>
      </div>
      <ol className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-2.5 text-subhead">
            <span aria-hidden className="mt-0.5 grid size-4.5 shrink-0 place-items-center">
              {item.status === "completed" ? (
                <Check className="size-4 text-success" strokeWidth={2.5} />
              ) : item.status === "in_progress" ? (
                <CircleDot className="size-4 text-accent" />
              ) : item.status === "cancelled" ? (
                <Minus className="size-4 text-ink-2" />
              ) : (
                <Circle className="size-4 text-ink-2" />
              )}
            </span>
            <span
              className={
                item.status === "completed"
                  ? "text-ink-2"
                  : item.status === "cancelled"
                    ? "text-ink-2 line-through"
                    : item.status === "in_progress"
                      ? "font-medium"
                      : ""
              }
            >
              {item.text}
              <span className="sr-only">
                {" · "}
                {t(
                  item.status === "in_progress"
                    ? "chat.plan.inProgress"
                    : item.status === "completed"
                      ? "chat.plan.completed"
                      : item.status === "cancelled"
                        ? "chat.plan.cancelled"
                        : "chat.plan.pending",
                )}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
});
