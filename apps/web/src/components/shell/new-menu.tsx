import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";

import { deferPopup } from "@/components/deferred-popup";
import { orpc } from "@/utils/orpc";
import { useShell } from "./shell-context";

const Menu = deferPopup("menu", () =>
  import("./new-menu-popup").then((module) => module.NewMenuPopup),
);

/**
 * "+" on an ink disc, always the trailing control over the Bots: a new Bot, a new group (from two
 * Bots on, or one Bot another person may share), or a new section. Someone who may not make Bots gets only what is left, or no button. Where neither a group nor a section can be made it is a plain link to
 * a new Bot.
 */
export function NewMenu() {
  const { t } = useTranslation();
  const { roster } = useShell();
  const button = cn(
    iconButtonVariants({ variant: "primary", size: "lg" }),
    "island-top:size-(--ng-bar-control)",
  );
  const icon = <Plus strokeWidth={2} aria-hidden />;

  const only = roster.rows.length === 1 && roster.rows[0]?.can.share ? roster.rows[0].id : null;
  const others = useQuery({
    ...orpc.shared.people.queryOptions({ input: { botIds: only ? [only] : [] } }),
    enabled: only !== null,
    staleTime: 60_000,
    meta: { ownErrorState: true },
  });
  const canGroup = roster.rows.length >= 2 || (others.data?.length ?? 0) > 0;
  if (!roster.canMake && !canGroup) return null;
  if (!roster.canSort && !canGroup) {
    return (
      <Link
        to="/bots/new"
        aria-label={t("shell.newBot")}
        title={t("shell.newBot")}
        className={button}
      >
        {icon}
      </Link>
    );
  }
  return (
    <Menu
      canGroup={canGroup}
      trigger={{
        "data-menu": "new",
        "aria-label": t("shell.newMenu"),
        title: t("shell.newMenu"),
        className: button,
        children: icon,
      }}
    />
  );
}
