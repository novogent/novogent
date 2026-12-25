import { type useBringOver, useBroughtWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";

import { useRosterWords } from "@/components/roster/words";
import { Notice } from "@/components/states";

/** What the newest import added, just now or on an earlier day, with the undo for all of it. */
export function LastImport({ over }: { over: ReturnType<typeof useBringOver> }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const what = useBroughtWords();
  const last = over.state.data?.last;
  const text =
    over.done ??
    (last
      ? t("bringOver.last", {
          when: words.time(last.at, Date.now()),
          what: what(last.counts),
        })
      : null);
  if (!text) return null;
  return (
    <div role="status">
      <Notice
        data-bring-over="last"
        action={
          <Button
            size="sm"
            busy={over.undoing}
            onClick={over.undo}
            disabled={over.keeping}
            data-action="bring-over-undo"
          >
            {t("bringOver.undo")}
          </Button>
        }
      >
        {text}
      </Notice>
    </div>
  );
}
