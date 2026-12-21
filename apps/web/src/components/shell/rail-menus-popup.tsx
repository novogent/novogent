import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { PanelTop } from "lucide-react";
import { Fragment, type ReactNode } from "react";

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
import { railAppPath, type RailEntry } from "./rail-pages";

/**
 * The rail's More menu: the pages the window has no room for on the rail, then the apps under
 * their label as on the rail, the open one marked and its pages under it, `page` the one open.
 */
export function MoreMenuPopup({
  more,
  current,
  page,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & {
  more: RailEntry[];
  current: string | null;
  page: string | null;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pages = more.filter((entry) => entry.kind === "page");
  const apps = more.flatMap((entry) => (entry.kind === "app" ? [entry.app] : []));
  const views = more.filter((entry) => entry.kind === "view");
  const item = (
    to: string,
    icon: ReactNode,
    name: string,
    go: () => void,
    { on = to === current, sub = false }: { on?: boolean; sub?: boolean } = {},
  ) => (
    <MenuItem
      key={to}
      data-rail-more={to}
      aria-current={on ? "page" : undefined}
      className={cn(sub && "ps-6 text-ink-2", on && "font-semibold text-ink [&_svg]:text-ink")}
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
        {pages.map((page) =>
          item(page.to, <page.icon aria-hidden />, t(page.label), () => {
            void navigate({ to: page.to });
          }),
        )}
        {apps.length > 0 ? (
          <>
            {pages.length > 0 ? <MenuSeparator /> : null}
            <MenuGroup>
              <MenuLabel>{t("shell.rail.apps")}</MenuLabel>
              {apps.map((app) => {
                const to = railAppPath(app);
                return (
                  <Fragment key={to}>
                    {item(
                      to,
                      <AppIcon mask={app.iconMask} className="size-4.5" />,
                      app.title,
                      () => {
                        void navigate({ to: "/apps/$app", params: { app: app.name } });
                      },
                      // On a listed page of it, that page is the one marked.
                      { on: to === current && page === null },
                    )}
                    {to === current
                      ? app.pages.map((sub) =>
                          item(
                            `${to}/${sub.path}`,
                            null,
                            sub.title,
                            () => {
                              void navigate({
                                to: "/apps/$app/$",
                                params: { app: app.name, _splat: sub.path },
                              });
                            },
                            { on: sub.path === page, sub: true },
                          ),
                        )
                      : null}
                  </Fragment>
                );
              })}
            </MenuGroup>
          </>
        ) : null}
        {views.length > 0 ? (
          <>
            {pages.length + apps.length > 0 ? <MenuSeparator /> : null}
            <MenuGroup>
              <MenuLabel>{t("views.title")}</MenuLabel>
              {views.map(({ to, view }) =>
                item(to, <PanelTop aria-hidden />, view.title, () => {
                  void navigate({ to: "/company/views", search: { view: view.name } });
                }),
              )}
            </MenuGroup>
          </>
        ) : null}
      </MenuContent>
    </Menu>
  );
}
