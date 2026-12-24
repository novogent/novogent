import { TOPIC_TITLE_MAX } from "@novogent/api/schemas/topic-id";
import type { Topic } from "@novogent/api/schemas/topics";
import { useTopicName } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { useTopicActions } from "./use-topics";

/** A topic's title as a field: Enter keeps it, Esc puts the old one back, leaving it keeps it. */
export function TopicRenameField({
  botId,
  topic,
  onDone,
  className,
}: {
  botId: string;
  topic: Topic;
  onDone: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const name = useTopicName();
  const actions = useTopicActions(botId);
  const [value, setValue] = useState(topic.title ?? "");
  const field = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => field.current?.select(), []);
  const finish = (keep: boolean) => {
    if (finished.current) return;
    finished.current = true;
    onDone();
    const title = value.trim();
    if (keep && title && title !== topic.title)
      void actions.rename(topic, title).then((problem) => {
        if (problem) toast.error(problem);
      });
  };
  return (
    <input
      ref={field}
      value={value}
      maxLength={TOPIC_TITLE_MAX}
      data-topic-title={topic.id}
      aria-label={t("topics.renameLabel", { name: name(topic) })}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
          event.preventDefault();
          finish(true);
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          finish(false);
        }
      }}
      className={cn(
        "h-7 w-full min-w-0 rounded-md bg-fill-1 px-1.5 text-footnote text-ink outline-none focus-visible:outline-2 focus-visible:outline-focus-ring",
        className,
      )}
    />
  );
}
