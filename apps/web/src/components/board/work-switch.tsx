import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { createContext, useContext, type ReactNode } from "react";

import { PageLead } from "@/components/page";
import { useWide } from "@/components/shell/browser";
import { useShownPath } from "@/components/shell/shown-path";

const SECTIONS: readonly { to: "/board" | "/routines" | "/files"; label: string }[] = [
  { to: "/board", label: "shell.board" },
  { to: "/routines", label: "shell.rail.routines" },
  { to: "/files", label: "shell.files" },
];

/** True inside a Work section on a phone, where the three sections share the tab's name. */
const OnWorkTab = createContext(false);

/**
 * On a phone the board, the routines and the files are one tab, Work, and a switch under the page's
 * title moves between them in place, so Back leaves the three for where they were opened. Links,
 * not a choice, since each is a page of its own; wide screens reach them from the rail instead.
 */
function WorkSwitch() {
  const { t } = useTranslation();
  const path = useShownPath();
  return (
    <nav
      aria-label={t("shell.work.sections")}
      data-work-switch
      className="flex rounded-full bg-fill-2 p-1"
    >
      {SECTIONS.map((section) => {
        const current = path === section.to;
        return (
          <Link
            key={section.to}
            to={section.to}
            replace
            aria-current={current ? "page" : undefined}
            className={cn(
              "flex h-9 min-w-0 flex-1 items-center justify-center rounded-full px-2 text-subhead font-medium transition-colors duration-150 select-none",
              current ? "bg-elevated text-ink shadow-float" : "text-ink-2 hover:text-ink",
            )}
          >
            <span className="truncate">{t(section.label)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** A Work page's route content, with the switch between the sections under its title on a phone. */
export function WorkSection({ children }: { children: ReactNode }) {
  const wide = useWide();
  return (
    <OnWorkTab.Provider value={!wide}>
      <PageLead.Provider value={wide ? null : <WorkSwitch />}>{children}</PageLead.Provider>
    </OnWorkTab.Provider>
  );
}

/**
 * The large title a Work section's page shows: on a phone the tab's name, Work, since the switch
 * under it names the section; in the wide frame, where the rail names each, the section's own.
 */
export function useWorkTitle(title: string): string {
  const { t } = useTranslation();
  return useContext(OnWorkTab) ? t("shell.work.tab") : title;
}
