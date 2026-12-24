import { View } from "react-native";

const DOT = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  quiet: "bg-ink-3",
} as const;

export type StatusTone = keyof typeof DOT;

/** A small dot of how something is doing; words beside it say the same. */
export function StatusDot({ tone }: { tone: StatusTone }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={`size-2 rounded-full ${DOT[tone]}`}
    />
  );
}
