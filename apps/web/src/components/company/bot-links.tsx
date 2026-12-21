import type { AccessState } from "@novogent/api/schemas/bot-access";
import { useTranslation } from "@novogent/i18n";
import { ArrowLeft, ArrowLeftRight, ArrowRight, type LucideIcon } from "lucide-react";

export const linked = (state: AccessState, from: string, to: string) =>
  state.links.some((link) => link.from === from && link.to === to);

type LinkDirection = "sends" | "receives" | "both";

const DIRECTION_ICON: Record<LinkDirection, LucideIcon> = {
  sends: ArrowLeft,
  receives: ArrowRight,
  both: ArrowLeftRight,
};

/** How the Bot `botId` is linked to `picked`: it may write to it, hear from it, or both. */
export function linkDirection(
  state: AccessState | undefined,
  picked: string,
  botId: string,
): LinkDirection | null {
  if (!state || picked === botId) return null;
  const receives = linked(state, picked, botId);
  if (linked(state, botId, picked)) return receives ? "both" : "sends";
  return receives ? "receives" : null;
}

/** On a Bot's card in the chart: which way messages may go between it and the picked Bot. */
export function LinkTag({ direction, name }: { direction: LinkDirection; name: string }) {
  const { t } = useTranslation();
  const Icon = DIRECTION_ICON[direction];
  return (
    <span
      data-link={direction}
      className="absolute -top-2.5 end-3 flex h-5 items-center gap-1 rounded-full bg-accent px-2 text-caption text-accent-ink"
    >
      <Icon aria-hidden className="size-3 rtl:-scale-x-100" strokeWidth={2.4} />
      <span aria-hidden>{t(`company.access.tag.${direction}`)}</span>
      <span className="sr-only">{t(`company.access.tagFull.${direction}`, { name })}</span>
    </span>
  );
}
