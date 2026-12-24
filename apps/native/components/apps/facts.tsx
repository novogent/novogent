import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { Children, type ReactNode } from "react";
import { View } from "react-native";

/** What is true of one app or view, each fact under its name, with a line about it at the foot. */
export function FactsCard({ footer, children }: { footer?: string; children: ReactNode }) {
  return (
    <Card>
      {Children.toArray(children).map((fact, index) => (
        <View key={index}>
          {index > 0 ? <View className="mx-4 h-px bg-line" /> : null}
          {fact}
        </View>
      ))}
      {footer ? (
        <>
          <View className="mx-4 h-px bg-line" />
          <Text size="footnote" tone="ink-2" className="px-4 py-2.5">
            {footer}
          </Text>
        </>
      ) : null}
    </Card>
  );
}

/** One fact: its name over its value. */
export function Fact({
  label,
  value,
  note,
  selectable = false,
  children,
}: {
  label: string;
  value?: string;
  /** What the value means, under it. */
  note?: string;
  /** The person may copy the value. */
  selectable?: boolean;
  children?: ReactNode;
}) {
  return (
    <View accessible={!selectable} className="gap-1 px-4 py-2.5">
      <Text size="footnote" tone="ink-2">
        {label}
      </Text>
      {value === undefined ? null : (
        <Text size="subhead" selectable={selectable}>
          {value}
        </Text>
      )}
      {note ? (
        <Text size="caption" tone="ink-2">
          {note}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** Names in code, each as a small grey pill, or `empty` in words. */
export function FactPills({ items, empty }: { items: readonly string[]; empty: string }) {
  if (items.length === 0)
    return (
      <Text size="subhead" tone="ink-2">
        {empty}
      </Text>
    );
  return (
    <View className="flex-row flex-wrap gap-1.5">
      {items.map((item) => (
        <View key={item} className="max-w-full rounded-full bg-fill-1 px-2.5 py-1">
          <Text size="caption">{item}</Text>
        </View>
      ))}
    </View>
  );
}
