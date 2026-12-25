import type { CarryOn } from "@novogent/api/schemas/carry-on";
import type { Reader } from "@novogent/core";
import { useCarryOn } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Hourglass, RotateCw } from "lucide-react";

import { Notice } from "@/components/states";

import { LimitedRoutines } from "./limited-routines";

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
  const { text, action, ending, byModel, decides, busy, goOn, end } = useCarryOn({
    botId,
    topic,
    name,
    carry,
    reader,
    manages,
  });
  return (
    <Notice icon={byModel ? <Hourglass /> : <RotateCw />} data-carry={carry.state}>
      <p role="status">{text}</p>
      {decides && (action || ending) ? (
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
          {manages && byModel ? (
            <Button
              size="sm"
              data-action="other-model"
              disabled={busy}
              onClick={() => onModel(() => goOn(true))}
            >
              {t("chat.carry.model")}
            </Button>
          ) : null}
          {ending ? (
            <Button size="sm" data-action="end" disabled={busy} onClick={end}>
              {ending}
            </Button>
          ) : null}
        </div>
      ) : null}
      {byModel ? <LimitedRoutines botId={botId} /> : null}
    </Notice>
  );
}
