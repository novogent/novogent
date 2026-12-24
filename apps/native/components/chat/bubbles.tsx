import { RawText as Text } from "@novogent/ui-native/components/text";
import { hasFormatting } from "@novogent/core";
import { memo, useMemo } from "react";
import { Pressable, View } from "react-native";

import { GroundContext } from "./ground";
import { Markdown } from "./markdown";
import { MentionText } from "./mention";
import { SpokenOnly } from "./spoken";

/**
 * A Bot's words in a chat or a group: a white bubble as wide as its words, with a small corner at
 * the top start.
 */
export const botBubble =
  "max-w-full self-start rounded-3xl rounded-ss-sm bg-elevated px-3.5 py-2.5";

/**
 * The person's own message in a Bot chat or a group: the ink's bubble with a small corner at the
 * bottom end, outlined while it waits its turn and ringed in danger once it failed. Words written
 * with Markdown are drawn as such; plain words stand exactly as they were typed.
 */
export const PersonBubble = memo(function PersonBubble({
  waiting = false,
  failed = false,
  text,
  by,
  onPress,
  expanded,
}: {
  text: string;
  waiting?: boolean;
  failed?: boolean;
  /** Who wrote it, which a screen reader hears before the words. */
  by?: string;
  onPress?: () => void;
  /** Whether what a press shows is shown. */
  expanded?: boolean;
}) {
  const rich = useMemo(() => hasFormatting(text), [text]);
  const body = (
    <View
      className={`rounded-3xl rounded-ee-sm px-3.5 py-2.5 ${
        waiting
          ? "border-2 border-ink-3"
          : failed
            ? "border-2 border-danger bg-accent"
            : "bg-accent"
      }`}
    >
      {rich ? (
        <Markdown text={text} />
      ) : (
        <Text className={`font-regular text-body ${waiting ? "text-ink" : "text-accent-ink"}`}>
          <MentionText text={text} />
        </Text>
      )}
    </View>
  );
  return (
    <GroundContext.Provider value={waiting ? "paper" : "ink"}>
      <View className="max-w-[85%] self-end">
        {rich && by ? <SpokenOnly>{by}</SpokenOnly> : null}
        {onPress ? (
          <Pressable
            // The words inside stay whole for a screen reader, links and code among them.
            accessible={!rich}
            accessibilityState={{ expanded }}
            accessibilityLabel={rich ? undefined : by ? `${by}: ${text}` : text}
            onPress={onPress}
          >
            {body}
          </Pressable>
        ) : (
          body
        )}
      </View>
    </GroundContext.Provider>
  );
});
