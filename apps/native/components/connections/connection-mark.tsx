import { connectionInitial } from "@novogent/core";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

/** A connection's mark: its initial on a neutral tile. Novogent ships no third-party logo. */
export function ConnectionMark({ name, size = 40 }: { name: string; size?: 40 | 64 }) {
  return (
    <View
      accessible={false}
      className={`items-center justify-center bg-fill-2 ${size === 64 ? "size-16 rounded-xl" : "size-10 rounded-md"}`}
    >
      <Text
        size={size === 64 ? "title" : "body"}
        tone="ink-2"
        strong
        maxFontSizeMultiplier={1.2}
        accessible={false}
      >
        {connectionInitial(name)}
      </Text>
    </View>
  );
}
