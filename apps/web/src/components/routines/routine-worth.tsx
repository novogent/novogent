import { useRoutineWorth } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Switch } from "@novogent/ui/components/switch";
import { cn } from "@novogent/ui/lib/utils";
import { useId } from "react";

/**
 * What a person says of a routine's worth: that it is needed however quiet it stays, which keeps it
 * out of "Worth a look", and how long its job takes by hand, which gives their own estimate of the
 * time saved.
 */
export function RoutineWorth({ botId, routineId }: { botId: string; routineId: string }) {
  const { t } = useTranslation();
  const worth = useRoutineWorth(botId, routineId);
  const field = useId();
  const note = useId();
  const kept = useId();
  if (!worth.ready) return null;
  return (
    <div data-routine-worth className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-footnote font-medium compact:text-subhead">
            {t("routines.detail.worth.needed")}
          </span>
          <span
            id={kept}
            className="block text-caption text-pretty text-ink-2 compact:text-footnote"
          >
            {t("routines.detail.worth.neededNote")}
          </span>
        </span>
        <Switch
          checked={worth.needed}
          busy={worth.saving}
          label={t("routines.detail.worth.needed")}
          describedBy={kept}
          onCheckedChange={worth.setNeeded}
        />
      </div>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          worth.saveMinutes();
        }}
      >
        <div className="flex items-center gap-3">
          <label
            htmlFor={field}
            className="min-w-0 flex-1 text-footnote font-medium compact:text-subhead"
          >
            {t("routines.detail.worth.byHand")}
          </label>
          <input
            id={field}
            name="by-hand"
            inputMode="numeric"
            autoComplete="off"
            value={worth.text}
            aria-invalid={worth.error ? true : undefined}
            aria-describedby={note}
            onChange={(event) => worth.setText(event.target.value)}
            onBlur={worth.saveMinutes}
            className={cn(
              "h-11 w-24 flex-none rounded-lg bg-elevated text-center text-body text-ink tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-focus-ring",
              worth.error && "outline-2 outline-danger",
            )}
          />
        </div>
        <p
          id={note}
          role={worth.error ? "alert" : undefined}
          className={cn(
            "mt-1 text-caption text-pretty compact:text-footnote",
            worth.error ? "text-danger" : "text-ink-2",
          )}
        >
          {worth.error ?? worth.saved ?? t("routines.detail.worth.byHandNote")}
        </p>
      </form>
    </div>
  );
}
