import { useTranslation } from "@novogent/i18n";
import { Popover, PopoverContent, PopoverTrigger } from "@novogent/ui/components/popover";
import { Link, useNavigate } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { useEffect, useState } from "react";

import { useChatPlace } from "@/components/chat/pane";

import { TopicsIcon } from "./rail";
import { TopicsList } from "./topics-list";
import { useTopics } from "@novogent/core/queries";
import { useStartTopic } from "./use-topics";

/**
 * The wide chat header's Topics button, with how many there are. It opens a panel of the Bot's
 * chats, which closes once one of them opens, with the way to the Bot's page at its foot.
 */
export function TopicsButton({
  botId,
  botName,
  topic,
  className,
}: {
  botId: string;
  botName: string;
  /** The topic open, null in the main chat. */
  topic: string | null;
  className: string;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const place = useChatPlace();
  const count = useTopics(botId).data?.length ?? 0;
  const startTopic = useStartTopic(botId);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [botId, topic]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        data-menu="topics"
        aria-label={
          count > 0
            ? `${t("topics.label")}, ${t("topics.count", { count })}`
            : `${t("topics.label")}, ${botName}`
        }
        title={t("topics.menuFor", { name: botName })}
        className={className}
      >
        <TopicsIcon />
        {/* A narrow column among several keeps the mark and the count. */}
        <span aria-hidden className="@max-lg:hidden">
          {t("topics.label")}
        </span>
        {/* A space, so the words read on screen stay part of the name. */}{" "}
        {count > 0 ? (
          <span aria-hidden className="font-normal text-ink-2 tabular-nums">
            {count}
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverContent
        data-topics-panel
        aria-label={t("topics.listOf", { name: botName })}
        align="end"
        sideOffset={8}
        className="flex max-h-[min(36rem,var(--available-height))] w-84 flex-col overflow-hidden rounded-xl p-0"
      >
        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2"
          onClick={(event) => {
            // The open chat's own link changes no address, so nothing else would close the panel.
            if (event.target instanceof Element && event.target.closest("a[aria-current=page]"))
              setOpen(false);
          }}
        >
          <TopicsList
            botId={botId}
            topic={topic}
            onNewTopic={() => {
              setOpen(false);
              startTopic();
            }}
            onGo={(id) => void navigate(place({ botId, topic: id }))}
            filterClass="sticky top-0 z-10 -mx-2 bg-elevated px-2 pt-1 pb-2"
          />
        </div>
        <Link
          to="/bots/$botId/about"
          params={{ botId }}
          data-action="bot-page"
          className="flex h-12 flex-none items-center gap-2.5 px-4.5 text-subhead text-ink-2 hairline-t hover:bg-fill-1 hover:text-ink focus-visible:-outline-offset-2"
        >
          <Settings aria-hidden className="size-4" strokeWidth={1.85} />
          {t("chat.openBot")}
        </Link>
      </PopoverContent>
    </Popover>
  );
}
