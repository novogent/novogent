import { ORPCError } from "@orpc/client";
import { useRef } from "react";
import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Select, type SelectOption } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";

import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

/** Only roster entries identify the computer. A Bot read in isolation can omit its machine. */
export function homeOf(bot: Bot): string {
  return bot.machine && !bot.machine.primary ? bot.machine.id : "primary";
}

type Placement = { profileName: string; name: string; hue: number };

/** The roster may include the new profile by the time a later setup step fails. */
export function usePlacement<T extends Pick<Placement, "profileName"> = Placement>() {
  const active = useRef<{ key: string; choice: T } | null>(null);
  return {
    take(key: string, choice: T) {
      if (active.current?.key === key) return active.current.choice;
      active.current = { key, choice };
      return choice;
    },
    clear() {
      active.current = null;
    },
    failed(error: unknown) {
      if (error instanceof ORPCError && error.code === "CONFLICT") active.current = null;
    },
  };
}

/** Check profile names and connection status against the same live roster. */
export function useHomeChoice(home: string) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const machines = useBotMachines();
  const options = new Map<string, SelectOption<string>>();
  const takenProfiles: string[] = [];
  // Without a primary row, a companion alone cannot establish that the main server is online.
  options.set("primary", {
    value: "primary",
    label: t("roster.machine.primary"),
    disabled: machines.size > 0,
    detail: machines.size > 0 ? t("roster.machine.offline") : undefined,
  });
  for (const { bot } of roster.rows) {
    const value = homeOf(bot);
    if (value === home) takenProfiles.push(bot.profileName);
    const machine = machines.get(bot.id);
    if (!machine) continue;
    options.set(value, {
      value,
      label: machine.label,
      detail: machine.status ?? undefined,
      disabled: machine.status !== null,
    });
  }
  const selected = options.get(home);
  const available = roster.status === "ready" && !!selected && !selected.disabled;
  return {
    home,
    takenProfiles,
    options,
    selected,
    available,
    visible: options.size > 1 || !available,
    status: roster.status,
    retry: roster.retry,
  };
}

export function HomeChoice({
  id,
  choice,
  onChange,
  disabled,
  className,
  label,
}: {
  id: string;
  choice: ReturnType<typeof useHomeChoice>;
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
