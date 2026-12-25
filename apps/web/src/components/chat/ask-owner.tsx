import { useAskOwner } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";

/**
 * What a stopped Bot's notice adds for the person writing to it: that what they send waits here,
 * and for anyone but an owner the press that asks the owners. They get one item however many ask.
 */
export function HeldNote({ botId, everyBot = false }: { botId: string; everyBot?: boolean }) {
  const { t } = useTranslation();
  const asking = useAskOwner(botId, everyBot);
  return (
    <>
      <p className="mt-0.5 text-footnote text-ink-2">
        {t(everyBot ? "chat.held.noteEveryBot" : "chat.held.note")}
      </p>
      {asking ? (
        <div role="status" className="mt-2">
          {asking.asked ? (
            <p data-asked className="text-footnote text-ink-2">
              {t("chat.held.asked")}
            </p>
          ) : (
            <Button size="sm" data-action="ask-owner" busy={asking.asking} onClick={asking.ask}>
              {t("chat.held.ask")}
            </Button>
          )}
        </div>
      ) : null}
    </>
  );
}
