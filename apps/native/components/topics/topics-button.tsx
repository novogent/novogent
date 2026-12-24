import { useTopics } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { Hash } from "lucide-react-native";
import { useState } from "react";

import { TopicsSheet } from "./topics-sheet";
import { useGoToTopic, useStartTopic } from "./use-topics";

/** The chat header's Topics button, with how many there are; it opens the sheet of the Bot's chats. */
export function TopicsButton({
  botId,
  botName,
  topic,
}: {
  botId: string;
  botName: string;
  /** The topic open, null in the main chat. */
  topic: string | null;
}) {
  const { t } = useTranslation();
  const count = useTopics(botId).data?.length ?? 0;
  const start = useStartTopic(botId);
  const show = useGoToTopic(botId);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        testID="topics"
        accessibilityLabel={`${t("topics.label")}, ${
          count > 0 ? t("topics.count", { count }) : botName
        }`}
        onPress={() => setOpen(true)}
        className="min-h-control-md min-w-control-md flex-row items-center justify-center gap-1.5 rounded-full bg-elevated px-3 shadow-card"
      >
        <Icon icon={Hash} size={20} />
        {count > 0 ? (
          <Text size="footnote" strong className="tabular-nums">
            {count}
          </Text>
        ) : null}
      </Pressable>
      <TopicsSheet
        botId={botId}
        botName={botName}
        topic={topic}
        open={open}
        onOpenChange={setOpen}
        onNew={start}
        onGo={show}
      />
    </>
  );
}
