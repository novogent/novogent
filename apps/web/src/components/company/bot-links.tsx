import type { LinkDirection } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { ArrowLeft, ArrowLeftRight, ArrowRight, type LucideIcon } from "lucide-react";

const DIRECTION_ICON: Record<LinkDirection, LucideIcon> = {
  sends: ArrowLeft,
  receives: ArrowRight,
  both: ArrowLeftRight,
};

/** On a Bot's card in the chart: which way messages may go between it and the picked Bot. */
export function LinkTag({ direction, name }: { direction: LinkDirection; name: string }) {
  const { t } = useTranslation();
  const Icon = DIRECTION_ICON[direction];
  return (
    <span
      data-link={direction}
      className="absolute -top-2.5 end-3 flex h-5 items-center gap-1 rounded-full bg-accent px-2 text-caption text-accent-ink"
    >
      <Icon aria-hidden className="size-3" strokeWidth={2.4} />
      <span aria-hidden>{t(`company.access.tag.${direction}`)}</span>
      <span className="sr-only">{t(`company.access.tagFull.${direction}`, { name })}</span>
    </span>
  );
}
