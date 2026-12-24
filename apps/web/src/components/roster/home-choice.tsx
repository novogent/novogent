import { type HomeChoiceState, useHomeChoiceOf } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";

import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

export { homeOf } from "@novogent/core/queries";

/** Checks profile names and connection status against the same live roster. */
export const useHomeChoice = (home: string): HomeChoiceState =>
  useHomeChoiceOf(home, useShell().roster, useBotMachines());

export function HomeChoice({
  id,
  choice,
  onChange,
  disabled,
  className,
  label,
}: {
  id: string;
  choice: HomeChoiceState;
  onChange: (home: string) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
}) {
  const { t } = useTranslation();
  if (!choice.visible) return null;
  const { home, options, selected, status, retry } = choice;
  const missing = t("roster.machine.missing", { id: home.slice(-6) });
  return (
    <div className={cn("space-y-3", className)}>
      {options.size > 1 ? (
        <div className="space-y-1.5">
          <label htmlFor={id} className="block px-1 text-footnote font-medium text-ink-2">
            {label ?? t("roster.machine.label")}
          </label>
          <Select
            id={id}
            name={id}
            value={selected?.value ?? null}
            placeholder={missing}
            options={[...options.values()]}
            disabled={disabled || status !== "ready"}
            onValueChange={onChange}
          />
        </div>
      ) : null}
      {status === "loading" ? (
        <ListSkeleton rows={2} />
      ) : status !== "ready" ? (
        <LoadError
          message={t(
            status === "offline" ? "roster.state.offlineTitle" : "roster.state.unreachableTitle",
          )}
          onRetry={retry}
        />
      ) : !selected ? (
        <Notice
          tone="warning"
          action={
            options.size === 1 ? (
              <Button
                size="sm"
                disabled={disabled || options.get("primary")?.disabled}
                onClick={() => onChange("primary")}
              >
                {t("roster.machine.primary")}
              </Button>
            ) : null
          }
        >
          {missing}
        </Notice>
      ) : selected.detail ? (
        <LoadError message={selected.detail} onRetry={retry} />
      ) : null}
    </div>
  );
}
