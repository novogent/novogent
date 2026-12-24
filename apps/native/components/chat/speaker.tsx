import { messageClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { useMemo } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { PersonMark } from "@/components/marks";
import { useSession } from "@/lib/session";

export { usePeoplePictures } from "@novogent/core/queries";

/**
 * What opens a run of a Bot's replies in a chat or a group: its face, its name, then the clock the
 * run began (`at`), or "Working" while a reply of the run is still being written.
 */
export function BotSpeaker({
  botId,
  hue,
  name,
  live,
  at,
}: {
  botId: string;
  hue: number;
  name: string;
  live: boolean;
  at: number | null;
}) {
  const { t, i18n } = useTranslation();
  return (
    <View className="flex-row items-center gap-2">
      <BotFace botId={botId} hue={hue} size={24} state={live ? "working" : "idle"} />
      <Text size="subhead" strong numberOfLines={1} accessibilityRole="header" className="shrink">
        {name}
      </Text>
      {live ? (
        <Text size="caption" tone="ink-2">
          {t("botState.working")}
        </Text>
      ) : at !== null ? (
        <Text size="caption" tone="ink-2" className="tabular-nums">
          {messageClock(at, i18n.language)}
        </Text>
      ) : null}
    </View>
  );
}

/** What opens a run of a person's messages, at the bubble's side: their name, then their picture. */
export function PersonSpeaker({ name, picture }: { name: string; picture: string | null }) {
  return (
    <View className="max-w-full flex-row items-center gap-2 self-end">
      <Text size="subhead" strong numberOfLines={1} accessibilityRole="header" className="shrink">
        {name}
      </Text>
      <PersonMark name={name} picture={picture} size={24} />
    </View>
  );
}

/** The reader as a chat shows them: their name and their picture, from the session. */
export function useReaderMark(): { id: string | null; name: string; picture: string | null } {
  const { person, picture } = useSession();
  return useMemo(
    () => ({ id: person.id, name: person.name, picture }),
    [person.id, person.name, picture],
  );
}
