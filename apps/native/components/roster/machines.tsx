import type { Bot } from "@novogent/api/schemas/bots";
import { machineLabels, type MachineText } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { useMemo } from "react";

import { useShell } from "@/components/shell/shell-context";

export type { MachineText };

/** The computer each Bot of the roster runs on, named where several could be meant. */
export function useBotMachines(): ReadonlyMap<string, MachineText> {
  const { rows } = useShell().roster;
  const bots = useMemo(() => rows.map((row) => row.bot), [rows]);
  return useMachineLabels(bots);
}

export function useRosterMachine(botId: string): MachineText | undefined {
  return useBotMachines().get(botId);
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

export function MachineLabel({ machine }: { machine: MachineText | undefined }) {
  if (!machine) return null;
  return (
    <Text size="caption" tone="ink-2" numberOfLines={1}>
      {machine.label}
    </Text>
  );
}

export function MachineStatus({ machine }: { machine: MachineText | undefined }) {
  if (!machine?.status) return null;
  return (
    <Text size="caption" tone="ink-2">
      {machine.status}
    </Text>
  );
}
