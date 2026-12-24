import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useRef } from "react";

import type { RosterState } from "../react/use-roster.ts";
import type { MachineText } from "../roster-words.ts";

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

/** One computer in the list a new Bot's place is picked from. */
export interface HomeOption {
  value: string;
  label: string;
  /** Why it cannot be picked now. */
  detail?: string | undefined;
  disabled?: boolean | undefined;
}

export type HomeChoiceState = ReturnType<typeof useHomeChoiceOf>;

/** Checks profile names and connection status against the same live roster. */
export function useHomeChoiceOf(
  home: string,
  roster: RosterState,
  machines: ReadonlyMap<string, MachineText>,
) {
  const { t } = useTranslation();
  const options = new Map<string, HomeOption>();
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
