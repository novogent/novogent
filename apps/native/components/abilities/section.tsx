import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import type { ReactNode } from "react";
import { View } from "react-native";

/** One part of the abilities page: its title, how many are on, and what it holds. */
export function Section({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count: string | null;
  children: ReactNode;
}) {
  return (
    <View testID={id} className="gap-4">
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-3 px-1">
        <Text size="title" accessibilityRole="header">
          {title}
        </Text>
        {count ? (
          <Text size="footnote" tone="ink-2" className="tabular-nums">
            {count}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** Says that a part holds nothing yet. */
export function NothingYet({ children }: { children: string }) {
  return (
    <Card className="px-4 py-5">
      <Text size="subhead" tone="ink-2">
        {children}
      </Text>
    </Card>
  );
}

/** Small lines under a heading, one per fact. */
export function Lines({ lines }: { lines: readonly (string | null)[] }) {
  return (
    <View className="gap-1">
      {lines.map((line) =>
        line ? (
          <Text key={line} size="footnote" tone="ink-2">
            {line}
          </Text>
        ) : null,
      )}
    </View>
  );
}
