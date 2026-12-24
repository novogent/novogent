import { cn } from "@novogent/ui/lib/utils";
import type { LinkProps } from "@tanstack/react-router";
import { createContext, useContext, useId, type ReactNode } from "react";

import { BackButton } from "@/components/back-button";
import { Page } from "@/components/page";
import { Settled } from "@/components/settled";
import { useShownPath } from "@/components/shell/shown-path";

import { settingsSectionAt } from "./sections";

/** Set by Settings' wide frame around the open section, whose page is then a part of the frame. */
export const SettingsFrame = createContext(false);

/**
 * A Settings page. On its own (a phone) it is a whole `Page` whose Back goes up to its section, or
 * to Settings from a section's own page. In the wide frame, beside the sections nav, it is the open
 * section: its name as the heading and its intro over the content, Back only on a page under a
 * section, and the content 640 px wide unless the page is drawn across the column (`wide`).
 */
export function SettingsPage({
  title,
  intro,
  backSearch,
  actions,
  aside,
  width = "column",
  children,
}: {
  title: string;
  intro?: ReactNode;
  backSearch?: LinkProps["search"];
  /** Icon buttons at the page's end (a menu). */
  actions?: ReactNode;
  /** A labelled action beside the title. */
  aside?: ReactNode;
  width?: "column" | "wide";
  children: ReactNode;
}) {
  const framed = useContext(SettingsFrame);
  const path = useShownPath();
  const heading = useId();
  const section = settingsSectionAt(path);
  const under = section !== null && path !== section.to;
  const back = { to: under ? section.to : "/settings", search: backSearch } as const;

  if (!framed) {
    return (
      <Page title={title} intro={intro} back={back} actions={actions} aside={aside} together>
        {children}
      </Page>
    );
  }
  return (
    <section aria-labelledby={heading} className="min-w-0">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-1 pt-1">
        <div className="flex min-w-[min(100%,18rem)] flex-1 items-center gap-3">
          {under ? <BackButton fallback={back} /> : null}
          <div className="min-w-0">
            <h2 id={heading} className="font-heading text-headline text-balance break-words">
              {title}
            </h2>
            {intro ? (
              <div className="mt-0.5 max-w-150 text-footnote text-pretty text-ink-2 compact:text-subhead">
                {intro}
              </div>
            ) : null}
          </div>
        </div>
        {aside || actions ? (
          <div className="flex shrink-0 items-center gap-2">
            {aside}
            {actions}
          </div>
        ) : null}
      </div>
      <Settled className={cn("space-y-8", width === "column" && "max-w-160")}>{children}</Settled>
    </section>
  );
}
