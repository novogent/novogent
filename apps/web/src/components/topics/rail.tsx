import type { Topic } from "@novogent/api/schemas/topics";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Pin, Plus, Users } from "lucide-react";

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

/** A stop's mark alone, for lists that draw no rail. */
export function StopMark({ kind }: { kind: StopKind }) {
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
export function RailStop({ kind, end = false }: { kind: StopKind; end?: boolean }) {
  const gap = `calc(50% + ${GAP[kind]})`;
  const line = "absolute start-(--rail) w-0.5 -translate-x-1/2 bg-line-strong";
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      <span className={cn(line, "top-0")} style={{ bottom: gap }} />
      {end ? null : <span className={cn(line, "bottom-0")} style={{ top: gap }} />}
      <span className="absolute start-(--rail) top-1/2 -translate-1/2">
        <StopMark kind={kind} />
      </span>
    </span>
  );
}

/** Two stops on a rail with their names: the topics of a chat. */
export function TopicsIcon({
  className,
  strokeWidth = 1.85,
}: {
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      aria-hidden
      className={className}
    >
      <path d="M6 4v16M12 8h8M12 16h8" />
      <circle cx="6" cy="8" r="2" fill="currentColor" />
      <circle cx="6" cy="16" r="2" fill="currentColor" />
    </svg>
  );
}
