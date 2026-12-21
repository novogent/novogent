import { useTranslation } from "@novogent/i18n";
import { Link } from "@tanstack/react-router";
import { ChevronRight, SquareKanban } from "lucide-react";

/** Open the board card a report or reminder refers to. */
export function CompanyCardLink({ cardId }: { cardId: string }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/board/$cardId"
      params={{ cardId }}
      data-report-card={cardId}
      className="flex h-12 items-center gap-2.5 rounded-xl bg-fill-1 px-3.5 text-body transition-colors hover:bg-fill-2 focus-visible:-outline-offset-2"
    >
      <SquareKanban aria-hidden className="size-4.5 shrink-0 text-ink-2" />
      <span className="min-w-0 flex-1 truncate">{t("company.reports.card", { id: cardId })}</span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-3 rtl:-scale-x-100" />
    </Link>
  );
}
