import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { ListTree } from "lucide-react";
import { Fragment, type ComponentProps } from "react";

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
import { MENU_LIFTED, usePageDrag } from "./menu-drag";
import { useRailEntry } from "./rail-entry";
import { RAIL_COUNT, railCurrent, railSubCurrent } from "./rail-item";
import { MORE_TITLES, moreColumns, type RailEntry } from "@novogent/core";
import { keepFocusAfterMenu } from "./shell-context";

// The rail's own row in a menu: a pill that leads with its icon.
const ROW = "flex-row-reverse rounded-full px-3 [&_svg]:size-4.5";

/**
 * The folded rail's More, whose icons have no room for a list with titles: the other pages, under titles that say what it is for, in two
 * columns when the list is long and the window wide. The open page is marked as on the rail, with
 * the open app's pages under it and `page` the one open. A page is dragged from here onto the rail.
 * The foot opens the menu's editor.
 */
export function MoreMenuPopup({
  more,
  current,
  page,
  waiting,
  still,
  dragging,
  onEdit,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & {
  more: RailEntry[];
  current: string | null;
  page: string | null;
  /** What waits for the person, when For you is one of the rows. */
  waiting: number;
  /** Nothing can be dragged now. */
  still: boolean;
  dragging: boolean;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { label, icon } = useRailEntry();
  const columns = moreColumns(more, current);

  const go = (entry: RailEntry) => {
    if (entry.kind === "app") void navigate({ to: "/apps/$app", params: { app: entry.app.name } });
    else if (entry.kind === "view")
      void navigate({ to: "/company/views", search: { view: entry.view.name } });
    else void navigate({ to: entry.to });
  };

  const row = (entry: RailEntry) => {
    const lit = entry.to === current;
    const count = entry.id === "waiting" ? waiting : 0;
    return (
      <Fragment key={entry.id}>
        <MoreItem
          page={entry.id}
          still={still}
          data-rail-more={entry.to}
          // On a listed page of an app, that page is the current one.
          aria-current={lit ? (entry.kind === "app" && page !== null ? "true" : "page") : undefined}
          aria-description={count > 0 ? t("shell.badge.waiting", { count }) : undefined}
          className={cn(ROW, lit && railCurrent)}
          icon={icon(entry)}
          onClick={() => go(entry)}
        >
          {count > 0 ? (
            <span className="flex items-center gap-2">
              <span className="truncate">{label(entry)}</span>
              <span data-count aria-hidden className={RAIL_COUNT}>
                {count > 99 ? "99+" : count}
              </span>
            </span>
          ) : (
            label(entry)
          )}
        </MoreItem>
        {lit && entry.kind === "app"
          ? entry.app.pages.map((sub) => (
              <MenuItem
                key={sub.path}
                data-rail-more={`${entry.to}/${sub.path}`}
                aria-current={sub.path === page ? "page" : undefined}
                className={cn(
                  "rounded-full ps-10.5 pe-3 text-ink-2",
                  sub.path === page && railSubCurrent,
                )}
                onClick={() => {
                  void navigate({
                    to: "/apps/$app/$",
                    params: { app: entry.app.name, _splat: sub.path },
                  });
                }}
              >
                {sub.title}
              </MenuItem>
            ))
          : null}
      </Fragment>
    );
  };

  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger {...trigger} />
      <MenuContent
        // From the rail's foot it grows upward, beside the pins so a page can be dragged onto them.
        side="inline-end"
        align="end"
        className={cn(
          "rounded-3xl p-2 transition-opacity",
          columns.length > 1 && "min-[900px]:max-w-(--available-width)",
          dragging && "opacity-0",
        )}
      >
        {more.length > 0 ? (
          <>
            <div
              className={cn(
                "grid gap-x-3 gap-y-2",
                columns.length > 1 && "min-[900px]:grid-cols-[repeat(2,minmax(0,14.5rem))]",
              )}
            >
              {columns.map((sections) => (
                <div key={sections[0]?.id} className="flex min-w-0 flex-col gap-2">
                  {sections.map(({ id, entries }) => (
                    <MenuGroup key={id} data-more-section={id}>
                      <MenuLabel className="px-3">{t(MORE_TITLES[id])}</MenuLabel>
                      {entries.map(row)}
                    </MenuGroup>
                  ))}
                </div>
              ))}
            </div>
            <MenuSeparator className="mx-3 my-2" />
          </>
        ) : null}
        <MenuItem
          data-action="edit-menu"
          className={cn(ROW, "text-ink-2")}
          icon={<ListTree strokeWidth={1.8} aria-hidden />}
          onClick={() => {
            keepFocusAfterMenu();
            onEdit();
          }}
        >
          {t("menuEditor.title")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/** A page's row in More, dragged onto the rail. */
function MoreItem({
  page,
  still,
  className,
  ...props
}: ComponentProps<typeof MenuItem> & { page: string; still: boolean; "data-rail-more": string }) {
  const drag = usePageDrag<HTMLDivElement>(page, still);
  return (
    <MenuItem
      ref={drag.ref}
      onClickCapture={drag.onClickCapture}
      className={cn("[-webkit-touch-callout:none]", className, drag.isDragging && MENU_LIFTED)}
      {...props}
    />
  );
}
