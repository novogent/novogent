import { useTranslation } from "@novogent/i18n";
import { useNavigate } from "@tanstack/react-router";

import { AppIcon } from "@/components/apps/app-icon";
import type { DeferredPopupProps } from "@/components/deferred-popup";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "./menu";
import { railEntryPath, type RailEntry } from "./rail-pages";

/** The rail's More menu: the pages the window has no room for on the rail, the open one marked. */
export function MoreMenuPopup({
  entries,
  current,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & { entries: readonly RailEntry[]; current: string | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger {...trigger} />
      <MenuContent side="right" align="start">
        {entries.map((entry) => {
          const to = railEntryPath(entry);
          const here = to === current;
          const item =
            entry.kind === "page"
              ? {
                  icon: <entry.page.icon aria-hidden />,
                  name: t(entry.page.label),
                  go: () => navigate({ to: entry.page.to }),
                }
              : {
                  icon: <AppIcon mask={entry.app.iconMask} className="size-4.5" />,
                  name: entry.app.title,
                  go: () => navigate({ to: "/apps/$app", params: { app: entry.app.name } }),
                };
          return (
            <MenuItem
              key={to}
              data-rail-more={to}
              aria-current={here ? "page" : undefined}
              className={here ? "font-semibold [&_svg]:text-ink" : undefined}
              icon={item.icon}
              onClick={() => void item.go()}
            >
              {item.name}
            </MenuItem>
          );
        })}
      </MenuContent>
    </Menu>
  );
}
