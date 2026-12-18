import { useTranslation } from "@novogent/i18n";
import { useNavigate } from "@tanstack/react-router";

import type { DeferredPopupProps } from "@/components/deferred-popup";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "./menu";
import type { RailPage } from "./rail-pages";

/** The rail's More menu: the pages the window has no room for on the rail, the open one marked. */
export function MoreMenuPopup({
  pages,
  current,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & { pages: readonly RailPage[]; current: RailPage["to"] | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger {...trigger} />
      <MenuContent side="right" align="start">
        {pages.map((page) => {
          const Icon = page.icon;
          const here = page.to === current;
          return (
            <MenuItem
              key={page.to}
              data-rail-more={page.to}
              aria-current={here ? "page" : undefined}
              className={here ? "font-semibold [&_svg]:text-ink" : undefined}
              icon={<Icon aria-hidden />}
              onClick={() => void navigate({ to: page.to })}
            >
              {t(page.label)}
            </MenuItem>
          );
        })}
      </MenuContent>
    </Menu>
  );
}
