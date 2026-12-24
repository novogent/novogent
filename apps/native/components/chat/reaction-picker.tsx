import { quickReactions, reactionRecents } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { SmilePlus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { View } from "react-native";

import { useSession } from "@/lib/session";

import { EmojiList } from "./emoji-list";

/**
 * The reaction button under a reply: a row of quick reactions (this phone's latest, then the
 * defaults) and a field for any emoji of the phone's own keyboard. Choosing the person's current
 * reaction again takes it off; `onPick` decides that from `mine`.
 */
export function ReactionPicker({
  mine,
  onPick,
}: {
  mine: string | null;
  onPick: (emoji: string) => void;
}) {
  const { t } = useTranslation();
  const { storage } = useSession();
  const recents = useMemo(() => reactionRecents(storage), [storage]);
  const [open, setOpen] = useState(false);
  const [quick, setQuick] = useState<string[]>([]);
  const pick = (emoji: string) => {
    setOpen(false);
    if (emoji !== mine) recents.remember(emoji);
    onPick(emoji);
  };
  return (
    <>
      <IconButton
        testID="react"
        icon={SmilePlus}
        label={t("chat.actions.react")}
        onPress={() => {
          setQuick(quickReactions(recents.read()));
          setOpen(true);
        }}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title={t("chat.actions.react")}>
        <View className="gap-4 px-5">
          <View className="flex-row flex-wrap justify-between gap-1">
            {quick.map((emoji) => (
              <Pressable
                key={emoji}
                accessibilityLabel={emoji}
                accessibilityState={{ selected: emoji === mine }}
                onPress={() => pick(emoji)}
                className={`size-12 items-center justify-center rounded-full ${
                  emoji === mine ? "bg-accent-soft" : "bg-fill-1"
                }`}
              >
                <Text size="title" maxFontSizeMultiplier={1.2}>
                  {emoji}
                </Text>
              </Pressable>
            ))}
          </View>
          <EmojiList onPick={pick} />
        </View>
      </Sheet>
    </>
  );
}
