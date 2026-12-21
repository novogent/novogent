import { useTranslation } from "@novogent/i18n";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { AppIcon } from "@/components/apps/app-icon";
import type { DeferredPopupProps } from "@/components/deferred-popup";

import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
} from "./menu";
import { railAppPath, type RailLayout } from "./rail-pages";

/**
 * The rail's More menu: the pages the window has no room for on the rail, then the apps under
 * their label as on the rail, the open one marked.
 */
export function MoreMenuPopup({
  more,
  current,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & { more: RailLayout["more"]; current: string | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const item = (to: string, icon: ReactNode, name: string, go: () => void) => (
    <MenuItem
      key={to}
      data-rail-more={to}
      aria-current={to === current ? "page" : undefined}
      className={to === current ? "font-semibold [&_svg]:text-ink" : undefined}
      icon={icon}
      onClick={go}
    >
      {name}
    </MenuItem>
  );
  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger {...trigger} />
      <MenuContent side="right" align="start">
        {more.pages.map((page) =>
          item(page.to, <page.icon aria-hidden />, t(page.label), () => {
            void navigate({ to: page.to });
          }),
        )}
        {more.apps.length > 0 ? (
          <>
            {more.pages.length > 0 ? <MenuSeparator /> : null}
            <MenuGroup>
              <MenuLabel>{t("shell.rail.apps")}</MenuLabel>
              {more.apps.map((app) =>
                item(
                  railAppPath(app),
                  <AppIcon mask={app.iconMask} className="size-4.5" />,
                  app.title,
                  () => {
                    void navigate({ to: "/apps/$app", params: { app: app.name } });
                  },
                ),
              )}
            </MenuGroup>
          </>
        ) : null}
      </MenuContent>
    </Menu>
  );
}
