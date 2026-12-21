import type { RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";
import type { ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { deferPopup } from "@/components/deferred-popup";

import { useRosterMachine } from "./machines";

/** The panel of what a Bot is doing now, opened by whatever `trigger` a caller draws. */
export const BotPeek = deferPopup("dialog", () =>
  import("./face-peek-popup").then((module) => module.FacePeekPopup),
);

/**
 * A roster row's face as a button: pressing it opens a panel with the Bot's state in words and each
 * thing it is doing now (its chat, a routine run, a task, a group, a chat in another app), with a
 * way to where each one can be seen. `badge` sits on the face's corner, positioned by its caller.
 */
export function FacePeek({
  row,
  size,
  className,
  badge,
}: {
  row: RosterRow;
  size: number;
  className?: string;
  badge?: ReactNode;
}) {
  const { t } = useTranslation();
  const machine = useRosterMachine(row.id);
  return (
    <BotPeek
      row={row}
      trigger={{
        "data-face-peek": row.id,
        "aria-label": t("roster.now.open", {
          name: machine?.botName ?? row.bot.name,
          state: t(`botState.${row.face}`),
        }),
        className: cn(
          "pressable relative grid flex-none place-items-center rounded-face",
          className,
        ),
        children: (
          <>
            <BotFace botId={row.id} hue={hueForBot(row.bot)} size={size} state={row.face} />
            {badge}
          </>
        ),
      }}
    />
  );
}
