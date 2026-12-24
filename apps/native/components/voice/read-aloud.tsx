import { readAloud, sentencesOf, stopReading, useIsReading } from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton, MainAction } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { Square, Volume2 } from "lucide-react-native";
import { View } from "react-native";

import { useVoicePlatform } from "@/lib/audio";

/**
 * Reads a finished reply or a report out loud in the Bot's voice, sentence by sentence; again stops
 * it. `look`: the quiet icon of a reply's actions, the lime disc and "Listen" under a scorecard
 * (`disc`), a white pill naming the voice on the wide one (`pill`), or a report's main action
 * (`main`).
 */
export function ReadAloudButton({
  botId,
  name,
  id,
  text,
  look = "icon",
}: {
  botId: string;
  name: string;
  id: string;
  text: string;
  look?: "icon" | "disc" | "pill" | "main";
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const platform = useVoicePlatform();
  const on = useIsReading(id);
  const words = on
    ? t("voice.stopReading")
    : look === "disc"
      ? t("voice.listen")
      : look === "icon"
        ? t("voice.readAloud")
        : t("voice.listenTo", { name });
  const icon = on ? Square : Volume2;
  const press = () => {
    if (on) return stopReading();
    const sentences = sentencesOf(text, t("voice.linkWord"));
    if (sentences.length === 0) return;
    readAloud(platform, botId, id, sentences, (problem) =>
      tell({
        tone: "error",
        text:
          problem === "notSetUp"
            ? t("voice.problems.cantSpeak", { name })
            : t("voice.problems.notSpoken"),
      }),
    );
  };

  if (look === "main")
    return (
      <MainAction testID="read-aloud" onPress={press} icon={icon}>
        {words}
      </MainAction>
    );
  if (look === "disc")
    return (
      <Pressable
        testID="read-aloud"
        onPress={press}
        className="min-h-control-md flex-row items-center gap-2 rounded-full ps-1.5 pe-2"
      >
        <View className="size-7.5 items-center justify-center rounded-full bg-highlight">
          <Icon icon={icon} size={16} tone="highlight-ink" />
        </View>
        <Text size="footnote" strong>
          {words}
        </Text>
      </Pressable>
    );
  if (look === "pill")
    return (
      <Pressable
        testID="read-aloud"
        onPress={press}
        className="min-h-control-md flex-row items-center gap-1.5 rounded-full bg-elevated ps-3 pe-4 shadow-card"
      >
        <Icon icon={icon} size={16} />
        <Text size="footnote" strong>
          {words}
        </Text>
      </Pressable>
    );
  return (
    <IconButton
      testID="read-aloud"
      icon={icon}
      label={words}
      variant={on ? "filled" : "quiet"}
      onPress={press}
    />
  );
}
