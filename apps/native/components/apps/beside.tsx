import { Text } from "@novogent/ui-native/components/text";
import type { ReactNode } from "react";
import { View } from "react-native";

/** The lists at the start and the open thing beside them, where an iPad has the room. */
export function Beside({ lists, children }: { lists: ReactNode; children: ReactNode }) {
  return (
    <View className="flex-row items-start gap-4">
      <View className="w-80 gap-4">{lists}</View>
      <View className="flex-1 gap-3">{children}</View>
    </View>
  );
}

/** The head of what is open beside the lists: its name, a line about it and its actions. */
export function BesideHead({
  leading,
  title,
  about,
  actions,
}: {
  leading?: ReactNode;
  title: string;
  about?: string;
  actions?: ReactNode;
}) {
  return (
    <View className="flex-row flex-wrap items-start justify-between gap-3 px-1">
      <View className="min-w-40 flex-1 flex-row items-start gap-3">
        {leading}
        <View className="flex-1 gap-0.5">
          <Text size="title" accessibilityRole="header">
            {title}
          </Text>
          {about ? (
            <Text size="subhead" tone="ink-2">
              {about}
            </Text>
          ) : null}
        </View>
      </View>
      <View className="flex-row items-center gap-2">{actions}</View>
    </View>
  );
}
