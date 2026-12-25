import type { DrawnIcon } from "@novogent/api/schemas/icons";
import { MARKED_UNREAD } from "@novogent/api/schemas/seen";
import { topicView } from "@novogent/api/schemas/topic-id";
import type { Topic } from "@novogent/api/schemas/topics";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Hash, Pin, Plus, Users } from "lucide-react";

import { AppIcon } from "@/components/apps/app-icon";
import { UnreadDot } from "@/components/roster/row";
import { useShell } from "@/components/shell/shell-context";

/** What a stop on the rail marks: the open topic, one at work, a pinned one, another, or a new one. */
export type StopKind = "open" | "running" | "pinned" | "plain" | "new";

export function stopOf(topic: Topic, current: boolean): StopKind {
  if (current) return "open";
  if (topic.running) return "running";
  return topic.pinned ? "pinned" : "plain";
}

/** Half of each mark with the air around it: where the rail stops short of the row's middle. */
const GAP: Record<StopKind, string> = {
  open: "0.6875rem",
  running: "0.5625rem",
  pinned: "0.625rem",
  plain: "0.5rem",
  new: "0.625rem",
};

/** The same for a topic with an icon, which is drawn larger. */
const ICON_GAP = "0.875rem";

/** Beside the name of a pinned topic whose icon stands where the pin would. */
export function PinMark({ topic }: { topic: Topic }) {
  if (!topic.pinned || !topic.icon) return null;
  return <Pin aria-hidden className="size-3 flex-none text-ink-2" strokeWidth={2} />;
}

/** Beside the name of a topic other people read too. */
export function SharedMark({ topic }: { topic: Topic }) {
  const { t } = useTranslation();
  if (!topic.audience) return null;
  const label = t("topics.shared", { count: topic.audience.people.length });
  return (
    <Users
      role="img"
      aria-label={label}
      data-shared-topic
      className="size-3.5 flex-none text-ink-2"
      strokeWidth={2}
    />
  );
}

/** Beside the name of a topic the person marked as unread, until they open it. */
export function UnreadMark({ botId, topic }: { botId: string; topic: Topic }) {
  const { t } = useTranslation();
  const { seen } = useShell().roster;
  if (seen[topicView(botId, topic.id)] !== MARKED_UNREAD) return null;
  return (
    <>
      <UnreadDot />
      <span data-topic-unread={topic.id} className="sr-only">
        {t("roster.markedUnread")}
      </span>
    </>
  );
}

/**
 * A stop's mark alone, for lists that draw no rail. A topic's icon takes the mark's place: on the
 * lime while the topic is open, with a green dot at its corner while it works.
 */
export function StopMark({ kind, icon }: { kind: StopKind; icon?: DrawnIcon | undefined }) {
  if (icon) {
    return (
      <span
        aria-hidden
        data-stop-icon={icon.name}
        className={cn(
          "relative -m-0.75 grid size-5.5 flex-none place-items-center rounded-full",
          kind === "open" ? "bg-highlight text-highlight-ink" : "text-ink-2",
        )}
      >
        <AppIcon mask={icon.mask} className={kind === "open" ? "size-3.5" : "size-4"} />
        {kind === "running" ? (
          <span className="absolute end-0 bottom-0 size-2 rounded-full bg-success" />
        ) : null}
      </span>
    );
  }
  if (kind === "pinned" || kind === "new") {
    const Icon = kind === "new" ? Plus : Pin;
    return <Icon aria-hidden className="size-3.5 flex-none text-ink-2" strokeWidth={2} />;
  }
  return (
    <span
      aria-hidden
      className={cn(
        "block flex-none rounded-full",
        kind === "open" && "size-4 border-2 border-highlight-edge bg-highlight",
        kind === "running" && "size-2.5 bg-success",
        kind === "plain" && "size-2 bg-ink-3",
      )}
    />
  );
}

/**
 * One row's part of the line that ties a Bot's topics to its face: the line above and below the
 * row's mark, centred on `--rail` from the row's start. The last row's line ends at its mark.
 */
export function RailStop({
  kind,
  icon,
  end = false,
}: {
  kind: StopKind;
  icon?: DrawnIcon | undefined;
  end?: boolean;
}) {
  const gap = `calc(50% + ${icon ? ICON_GAP : GAP[kind]})`;
  const line = "absolute start-(--rail) w-0.5 -translate-x-1/2 rtl:translate-x-1/2 bg-line-strong";
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      <span className={cn(line, "top-0")} style={{ bottom: gap }} />
      {end ? null : <span className={cn(line, "bottom-0")} style={{ top: gap }} />}
      <span className="absolute start-(--rail) top-1/2 -translate-1/2">
        <StopMark kind={kind} icon={icon} />
      </span>
    </span>
  );
}

/** The mark of a Bot's topics wherever they are named: a channel's "#". */
export function TopicsIcon({
  className,
  strokeWidth = 1.85,
}: {
  className?: string;
  strokeWidth?: number;
}) {
  return <Hash aria-hidden className={className} strokeWidth={strokeWidth} />;
}
