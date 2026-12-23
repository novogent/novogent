import type { Bot } from "@novogent/api/schemas/bots";
import { machineLabels, type MachineText } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { createContext, useContext, useMemo } from "react";

import { useShell } from "@/components/shell/shell-context";

export type { MachineText };

export const RosterMachines = createContext<ReadonlyMap<string, MachineText>>(new Map());

export function useRosterMachine(botId: string) {
  return useContext(RosterMachines).get(botId);
}

export function useBotMachines() {
  const { rows } = useShell().roster;
  const bots = useMemo(() => rows.map((row) => row.bot), [rows]);
  return useMachineLabels(bots);
}

/** Resolve labels against all Bots so a search or a folded section never hides a collision. */
export function useMachineLabels(bots: readonly Bot[]) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  return useMemo(
    () => machineLabels(bots, (key, values) => t(key, values ?? {}), language),
    [bots, language, t],
  );
}

/** A label beside a title keeps its own space even when the Bot's name is long. */
export function MachineLabel({
  machine,
  inline = false,
}: {
  machine: MachineText | undefined;
  inline?: boolean;
}) {
  if (!machine) return null;
  return (
    <span
      className={cn(
        "block min-w-0 text-caption text-ink-2 compact:text-footnote",
        inline ? "max-w-1/2 truncate" : "break-words",
      )}
      title={machine.label}
    >
      {machine.label}
    </span>
  );
}

export function MachineStatus({ machine }: { machine: MachineText | undefined }) {
  return machine?.status ? (
    <span className="block min-w-0 text-caption text-pretty text-ink-2 compact:text-footnote">
      {machine.status}
    </span>
  ) : null;
}
