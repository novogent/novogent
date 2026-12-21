import type { Bot } from "@novogent/api/schemas/bots";
import { foldText } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { createContext, useContext, useMemo } from "react";

import { useShell } from "@/components/shell/shell-context";

export interface MachineText {
  label: string;
  status: string | null;
  /** A name for controls whose only visible content is an icon. */
  botName: string;
}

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
  const seen = useMemo(
    () => new Intl.DateTimeFormat(language, { dateStyle: "short", timeStyle: "short" }),
    [language],
  );
  return useMemo(() => {
    const machines = new Map<string, { name: string; key: string; status: string | null }>();
    const taken = new Set<string>();
    const repeated = new Set<string>();
    for (const bot of bots) {
      const home = bot.machine;
      if (!home || machines.has(home.id)) continue;
      const name = home.primary
        ? t("roster.machine.primary")
        : (home.label ?? t("roster.machine.unnamed"));
      const key = foldText(name).folded.replace(/ +/g, " ");
      if (taken.has(key)) repeated.add(key);
      taken.add(key);
      const status =
        home.state === "online"
          ? null
          : [
              t(`roster.machine.${home.state}`),
              home.lastSeenAt === null
                ? t("roster.machine.never")
                : t("roster.machine.seen", { when: seen.format(home.lastSeenAt) }),
            ].join(" · ");
      machines.set(home.id, { name, key, status });
    }

    const result = new Map<string, MachineText>();
    if (!machines.size) return result;
    const ids = [...machines.keys()];
    let width = 6;
    while (new Set(ids.map((id) => id.slice(-width))).size < ids.length) width++;
    for (const bot of bots) {
      const home = bot.machine;
      if (!home) continue;
      const machine = machines.get(home.id);
      if (!machine) continue;
      const { name, key, status } = machine;
      const distinguish = (!home.primary && !home.label) || repeated.has(key);
      const label = distinguish ? `#${home.id.slice(-width)} · ${name}` : name;
      result.set(bot.id, { label, status, botName: `${bot.name} · ${label}` });
    }
    return result;
  }, [bots, seen, t]);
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
