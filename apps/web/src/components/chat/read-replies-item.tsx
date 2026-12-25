import { useVoiceStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { DropdownMenuCheckboxItem } from "@novogent/ui/components/dropdown-menu";

import { useReadsReplies } from "@/lib/use-reads-replies";

/** The chat menu's switch that reads this Bot's replies aloud here; gone while it cannot speak. */
export function ReadRepliesItem({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const [on, set] = useReadsReplies(botId);
  const { data: voice } = useVoiceStatus(botId);
  if (voice?.speaks === false) return null;
  const costs = voice ? voice.inUse !== "hermes" : false;
  return (
    <DropdownMenuCheckboxItem data-item="read-aloud" checked={on} onCheckedChange={set}>
      <span className="flex min-w-0 flex-col">
        {t("voice.replies.read")}
        {costs ? (
          <span className="max-w-56 text-footnote text-pretty whitespace-normal text-ink-2">
            {t(voice?.inUse === "other" ? "voice.replies.mayCost" : "voice.replies.costs")}
          </span>
        ) : null}
      </span>
    </DropdownMenuCheckboxItem>
  );
}
