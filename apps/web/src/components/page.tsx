import { cn } from "@novogent/ui/lib/utils";
import type { LinkProps } from "@tanstack/react-router";
import { createContext, useContext, useId, type ComponentProps, type ReactNode } from "react";

import { BackButton } from "@/components/back-button";
import { PaletteButton } from "@/components/palette/button";
import { Settled } from "@/components/settled";
import { useWide } from "@/components/shell/browser";
import { MenuButton } from "@/components/shell/menu-button";
import { useShownPath } from "@/components/shell/shown-path";
import { isRailTop } from "@novogent/core";
import { useTabPage } from "@/components/shell/tab-bar";
import { TitleSpace } from "@/components/shell/title-bar";
import { useScrolled } from "@/lib/use-scrolled";

const WIDTH = { column: "max-w-160", wide: "max-w-280", full: "" } as const;

/**
 * What a route sets under the large title of the page it shows, such as the switch between the
 * Work sections, so the route adds it without the screen knowing. A page inside it starts empty.
 */
export const PageLead = createContext<ReactNode>(null);

/**
 * The frame every page shares. On a phone, a 52 px bar that takes the ground with the page's name
 * once the large title scrolls under it, Back at its start and the page's actions at its end, then
 * the large title, an intro and the content; a tab page opens the menu from the bar's start in
 * place of Back and ends it with search. In the wide frame the rail lights the page it opens, so
 * such a page has no bar: its title stands 36 px down with the actions at the row's end, 32 px in
 * from the island's sides. Sections inside stack 16 px apart, 24 px in the wide frame.
 */
export function Page({
  title,
  barTitle,
  intro,
  back,
  field,
  search,
  actions,
  aside,
  width = "column",
  fill = false,
  together = false,
  children,
}: {
  title: string;
  /** The bar's small title when it names where the page is rather than the page (a folder). */
  barTitle?: string;
  intro?: ReactNode;
  /**
   * The page this one sits under, where Back goes when the app opened this page first. A phone's
   * tab page has none, and in the wide frame a page the rail opens shows none.
   */
  back?: LinkProps;
  /**
   * A field that fills a phone's bar between Back and the actions, such as a search; in the wide
   * frame it stands at the title row's end, sized by the field itself.
   */
  field?: ReactNode;
  /**
   * The phone bar's search disc before the actions. A tab page opens the palette there unless it
   * passes its own search, or `false` where its board draws none.
   */
  search?: ReactNode;
  /** Icon buttons at the bar's end (a "+", a menu); in the wide frame, at the title row's end. */
  actions?: ReactNode;
  /** A labelled action beside the large title (New task, Upload). */
  aside?: ReactNode;
  /** `column` reads at 640 px, `wide` holds a page drawn across the island at 1120 px, `full` fills it (the board). */
  width?: keyof typeof WIDTH;
  /**
   * The page holds the pane's height and its content takes what the title leaves, scrolling in its
   * own parts rather than as a page: the wide board, whose columns each scroll.
   */
  fill?: boolean;
  /** Its parts load data of their own and show together, so none pushes the others down. */
  together?: boolean;
  children: ReactNode;
}) {
  const scrolled = useScrolled(24);
  const frame = WIDTH[width];
  const lead = useContext(PageLead);
  const wide = useWide();
  const shownPath = useShownPath();
  const tabPage = useTabPage();
  const showBack = back && !(wide && isRailTop(shownPath));
  // In the wide frame the bar stands only for Back; the actions move beside the title.
  const bar = !wide || showBack;
  const end = wide ? actions : null;
  const barSearch = search === undefined ? tabPage && <PaletteButton size="lg" /> : search;
  return (
    <div className={cn("relative bg-bg", fill ? "flex h-pane flex-col" : "min-h-pane")}>
      <h1 className="sr-only">{title}</h1>
      {bar ? (
        <header
          data-scrolled={scrolled || undefined}
          className="island-top:title-bar sticky top-(--ng-page-top) z-20 scroll-edge pt-[env(safe-area-inset-top)]"
        >
          <div
            className={cn(
              "relative mx-auto flex h-(--ng-bar-h) items-center px-4 min-[900px]:px-6",
              frame,
            )}
          >
            {tabPage ? <MenuButton /> : showBack ? <BackButton fallback={back} /> : null}
            {field && !wide ? (
              <div className="ms-2 flex min-w-0 flex-1 not-last:me-2">{field}</div>
            ) : null}
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-x-24 truncate text-center text-subhead font-semibold transition-opacity duration-300",
                scrolled ? "opacity-100" : "opacity-0",
              )}
            >
              {barTitle ?? title}
            </span>
            {!wide && (actions || barSearch) ? (
              <div className="relative ms-auto flex items-center gap-2">
                {barSearch}
                {actions}
              </div>
            ) : null}
          </div>
        </header>
      ) : (
        <TitleSpace />
      )}
      {/* The room under the end clears a toast, so the page's last control can scroll above one. */}
      <main
        className={cn(
          "relative mx-auto px-4 min-[900px]:px-8",
          fill
            ? "flex min-h-0 w-full flex-1 flex-col pb-6"
            : "pb-[max(5rem,env(safe-area-inset-bottom))]",
          frame,
        )}
      >
        <div
          className={cn(
            "flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-1 pt-2 min-[900px]:px-0",
            bar ? null : "pt-(--ng-page-lead)",
            lead ? "pb-3" : "pb-4 min-[900px]:pb-5",
          )}
        >
          {/* Narrower than this, the actions wrap under the title instead of squeezing its intro. */}
          <div className="min-w-[min(100%,18rem)] flex-1">
            <p className="font-heading text-large text-balance break-words">{title}</p>
            {intro ? (
              <div className="mt-0.5 text-footnote text-pretty text-ink-2 compact:text-subhead">
                {intro}
              </div>
            ) : null}
          </div>
          {aside || end || (field && wide) ? (
            <div className="flex shrink-0 items-center gap-2">
              {wide ? field : null}
              {aside}
              {end}
            </div>
          ) : null}
        </div>
        {lead ? <div className="pb-6">{lead}</div> : null}
        <PageLead.Provider value={null}>
          {together ? (
            <Settled className="space-y-4 min-[900px]:space-y-6">{children}</Settled>
          ) : (
            <div
              className={cn(
                "space-y-4 min-[900px]:space-y-6",
                fill && "flex min-h-0 flex-1 flex-col",
              )}
            >
              {children}
            </div>
          )}
        </PageLead.Provider>
      </main>
    </div>
  );
}

/**
 * A titled part of a page, between the large title and a list's footnote label: a `title` heading
 * in Roundo at the column's edge with an optional note or action at its end (a count, "See all").
 */
export function Section({
  title,
  aside,
  children,
  className,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  title: ReactNode;
  aside?: ReactNode;
}) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className={cn("space-y-3", className)} {...props}>
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id={heading} className="min-w-0 font-heading text-title break-words">
          {title}
        </h2>
        {/* A link here is one small word; its press area grows into the space around the heading. */}
        {aside ? (
          <div className="shrink-0 text-footnote text-ink-2 [&>a]:relative [&>a]:after:absolute [&>a]:after:-inset-x-2 [&>a]:after:-top-5 [&>a]:after:-bottom-2.5 [&>a]:hover:text-ink">
            {aside}
          </div>
        ) : null}
      </div>
      {children}
    </section>
  );
}
