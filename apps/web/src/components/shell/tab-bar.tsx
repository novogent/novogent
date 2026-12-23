import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Link, useMatch } from "@tanstack/react-router";
import {
  PanelsTopLeft,
  Inbox,
  MessagesSquare,
  Plus,
  SquareKanban,
  type LucideIcon,
} from "lucide-react";

import { useForYou } from "@/components/for-you/use-for-you";
import { asideWindow } from "@/lib/desktop";

import { useKeyboardOpen, useWide } from "./browser";
import { ChatsBadge, ChatsBadgeWords, CountBadge } from "./chats-badge";
import { useShownPath } from "./shown-path";

const TABS: readonly {
  to: "/" | "/waiting" | "/company" | "/board";
  icon: LucideIcon;
  label: string;
  /** The pages it is the current tab on; Work holds the board, the routines and the files. */
  pages: readonly string[];
}[] = [
  { to: "/", icon: MessagesSquare, label: "shell.sidebar", pages: ["/"] },
  { to: "/waiting", icon: Inbox, label: "shell.forYou.title", pages: ["/waiting"] },
  {
    to: "/board",
    icon: SquareKanban,
    label: "shell.work.tab",
    pages: ["/board", "/routines", "/files"],
  },
  { to: "/company", icon: PanelsTopLeft, label: "shell.workspaceTab", pages: ["/company"] },
];

/**
 * Whether the page on screen is a phone's tab page, which the tab bar shows on and whose bar opens
 * the menu: a top-level page under 900 px. Every page under one is pushed without them, and so is
 * an item For you opens as a page of its own (`/waiting?open=`), which has Back instead.
 */
export function useTabPage(): boolean {
  const wide = useWide();
  const path = useShownPath();
  const opened = useMatch({
    from: "/_auth/waiting",
    shouldThrow: false,
    select: (match) => match.search.open !== undefined,
  });
  // A small chat window of the desktop app is for its chat; the pages are in the company's window.
  return !wide && !opened && !asideWindow && TABS.some((tab) => tab.pages.includes(path));
}

/**
 * The phone's tabs under 900 px (design system §5): a white pill floating over the page above the
 * safe area, the current tab a pill of the ink, holding the Bots, with a dot while replies are unread, For you, with how many things
 * wait for the person, Work (the board, the routines and the files) and the Company, on their
 * top-level pages only, and beside it the lime round button that gives a task. Under it the list
 * fades into the grey ground over 128 px. Both step away while the on-screen keyboard is open. Wide
 * screens reach the same sections from the rail.
 */
export function TabBar({ onGive }: { onGive: () => void }) {
  const { t } = useTranslation();
  const path = useShownPath();
  const keyboard = useKeyboardOpen();
  const { count } = useForYou();
  return (
    <>
      <div
        aria-hidden
        className={cn(
          "pointer-events-none fixed inset-x-0 bottom-0 z-30 h-32 bg-linear-to-b from-transparent to-bg to-70% transition-[opacity,visibility] duration-200 ease-out",
          keyboard && "invisible opacity-0",
        )}
      />
      <div
        className={cn(
          "fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-30 mx-auto flex h-16 max-w-120 items-center gap-2 transition-[translate,opacity,visibility] duration-200 ease-out",
          keyboard && "invisible translate-y-4 opacity-0",
        )}
      >
        <nav
          id="tab-bar"
          aria-label={t("shell.tabs")}
          className="flex h-16 min-w-0 flex-1 rounded-full bg-elevated p-1.5 shadow-float"
        >
          <ul className="flex min-w-0 flex-1">
            {TABS.map((tab) => {
              const current = tab.pages.includes(path);
              const Icon = tab.icon;
              const chats = tab.to === "/";
              const waiting = tab.to === "/waiting" && count > 0;
              return (
                <li key={tab.to} className="flex min-w-0 flex-1">
                  <Link
                    to={tab.to}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "pressable flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-tab font-medium select-none",
                      current ? "bg-accent text-accent-ink" : "text-ink-2 hover:text-ink",
                    )}
                  >
                    <span className="relative">
                      <Icon aria-hidden className="size-5" strokeWidth={current ? 2 : 1.8} />
                      {chats ? <ChatsBadge waiting={false} /> : null}
                      {waiting ? <CountBadge count={count} data-for-you-badge={count} /> : null}
                    </span>
                    <span className="max-w-full truncate px-1">{t(tab.label)}</span>
                    {chats ? <ChatsBadgeWords waiting={false} /> : null}
                    {waiting ? (
                      <span className="sr-only">{t("shell.badge.waiting", { count })}</span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <button
          type="button"
          data-give-task
          aria-label={t("shell.give.title")}
          title={t("shell.give.title")}
          onClick={() => onGive()}
          className="pressable grid size-16 flex-none place-items-center rounded-full bg-highlight text-highlight-ink shadow-float"
        >
          <Plus aria-hidden className="size-6" strokeWidth={2.2} />
        </button>
      </div>
    </>
  );
}
