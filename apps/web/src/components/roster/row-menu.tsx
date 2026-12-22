import type { RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Ellipsis } from "lucide-react";

import { deferPopup } from "@/components/deferred-popup";

import { useRosterMachine } from "./machines";

const Menu = deferPopup("menu", () =>
  import("./row-menu-popup").then((module) => module.RowMenuPopup),
);

/**
 * A Bot row's menu, opened from its "…" button, a right click or a held finger: start a new topic
 * with the Bot, edit it, file it on a section, or go to its page to delete it (the Bot page owns
 * deleting).
 */
export function RowMenu({
  row,
  open,
  onOpenChange,
  roomy,
  above = false,
}: {
  row: RosterRow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomy: boolean;
  /** Stands on line 1, where the row's line 2 ends in a control of its own. */
  above?: boolean;
}) {
  const { t } = useTranslation();
  const name = useRosterMachine(row.id)?.botName ?? row.bot.name;
  return (
    <Menu
      row={row}
      open={open}
      onOpenChange={onOpenChange}
      trigger={{
        "data-row-menu": row.id,
        "aria-label": t("roster.more", { name }),
        title: t("roster.more", { name }),
        className: cn(
          iconButtonVariants({ size: "sm" }),
          "absolute [&_svg]:size-4.5",
          "opacity-0 transition-opacity duration-150 group-hover/row:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100",
          // A finger holds the row instead; the button stays in place only to anchor the menu.
          "pointer-coarse:pointer-events-none",
          above
            ? "end-2.5 top-1.5 size-6 before:hidden"
            : cn("top-1/2 -translate-y-1/2", roomy ? "right-3 size-9" : "right-2 size-8"),
        ),
        children: <Ellipsis strokeWidth={2} aria-hidden />,
      }}
    />
  );
}
