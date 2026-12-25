import { groupWaits } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import type { ComponentProps } from "react";

import { RAIL_COUNT } from "./rail-item";
import { useShell } from "./shell-context";

/** What waits in the chats: things only the person can do ("Waiting for you"), and unread replies. */
function useChatsNews(): { waiting: number; unread: number } {
  const { roster, groups, access } = useShell();
  const asking = roster.waiting.length + groupWaits(groups.groups, roster.rows).length;
  return {
    waiting: asking + access.requests.filter((request) => !request.allowed).length,
    unread: roster.unreadCount + groups.unread.size,
  };
}

/**
 * A count beside a name: the lime highlight while it is the person's to act on, a quiet grey for
 * one that only informs. The words for it go elsewhere.
 */
export function CountPill({
  count,
  quiet = false,
  className,
  ...props
}: ComponentProps<"span"> & { count: number; quiet?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-4.5 min-w-4.5 flex-none place-items-center rounded-full px-1 text-caption font-semibold tabular-nums",
        quiet ? "bg-fill-3 text-ink-2" : "bg-highlight text-highlight-ink",
        className,
      )}
      {...props}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** A `CountPill` on an icon's corner, in a relative box around the icon. */
export function CountBadge({ count, ...props }: ComponentProps<"span"> & { count: number }) {
  return <CountPill count={count} className="absolute -end-2.5 -top-2 animate-pop" {...props} />;
}

/**
 * The Chats button's mark on its icon's corner, for pages without the list of Bots: how many things
 * wait for the person, or a dot while only replies are unread. Place it in a relative box around
 * the icon, with `ChatsBadgeWords` after the button's name. The phone's Bots tab passes `waiting`
 * false, since the For you tab beside it counts what waits.
 */
export function ChatsBadge({ waiting: counted = true }: { waiting?: boolean }) {
  const { waiting, unread } = useChatsNews();
  if (counted && waiting > 0) return <CountBadge count={waiting} data-chats-badge={waiting} />;
  if (!unread) return null;
  return (
    <span
      aria-hidden
      data-chats-badge="unread"
      className="absolute -end-1 -top-1 size-2.5 animate-pop rounded-full bg-accent"
    />
  );
}

/**
 * What waits behind a row of the rail, one look for all of them: at the row's end, or on its icon's
 * corner where the folded rail shows no more (then in a relative box around the icon).
 */
export function RailCount({
  count,
  corner = false,
  ...props
}: Omit<ComponentProps<"span">, "className" | "children"> & { count: number; corner?: boolean }) {
  if (count === 0) return null;
  return corner ? (
    <CountPill
      count={count}
      className="absolute -end-2.5 -top-1.5 animate-pop ring-2 ring-frame"
      {...props}
    />
  ) : (
    <span aria-hidden data-count className={RAIL_COUNT} {...props}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** `RailCount` of the chats with unread replies; `ChatsBadgeWords` says it. */
export function ChatsCount({ corner = false }: { corner?: boolean }) {
  return <RailCount count={useChatsNews().unread} corner={corner} data-chats-badge="unread" />;
}

/** What `ChatsBadge` and `ChatsCount` show, in words for assistive technology. */
export function ChatsBadgeWords({ waiting: counted = true }: { waiting?: boolean }) {
  const { t } = useTranslation();
  const { waiting, unread } = useChatsNews();
  if (counted && waiting > 0)
    return <span className="sr-only">{t("shell.badge.waiting", { count: waiting })}</span>;
  return unread ? (
    <span className="sr-only">{t("shell.badge.unread", { count: unread })}</span>
  ) : null;
}
