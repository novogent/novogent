import type { CarryOn } from "@novogent/api/schemas/carry-on";
import type { Reader } from "@novogent/core";
import { useCarryOn } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Hourglass } from "lucide-react";

import { Notice } from "@/components/states";

/**
 * A reply that stopped halfway and how it goes on: by itself at a time, or when a person says so.
 * It stands where the card of a failed reply does, and changes in place as the wait does.
 */
export function CarryCard({
  botId,
  topic,
  name,
  carry,
  reader,
  manages,
  onModel,
}: {
  botId: string;
  topic: string | null;
  name: string;
  carry: CarryOn;
  reader: Reader | null;
  manages: boolean;
  /** Opens the model picker, and calls back once another model was chosen. */
  onModel: (chosen: () => void) => void;
}) {
  const { t } = useTranslation();
  const { text, action, decides, busy, goOn, end } = useCarryOn({
    botId,
    topic,
    name,
    carry,
    reader,
    manages,
  });
  return (
    <Notice icon={<Hourglass />} data-carry={carry.state}>
      <p role="status">{text}</p>
      {decides ? (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {action ? (
            <Button
              size="sm"
              variant="primary"
              data-action="go-on"
              busy={busy}
              onClick={() => goOn()}
            >
              {action}
            </Button>
          ) : null}
          {manages ? (
            <Button
              size="sm"
              data-action="other-model"
              disabled={busy}
              onClick={() => onModel(() => goOn(true))}
            >
              {t("chat.carry.model")}
            </Button>
          ) : null}
          <Button size="sm" data-action="end" disabled={busy} onClick={end}>
            {t("chat.carry.end")}
          </Button>
        </div>
      ) : null}
    </Notice>
  );
}
