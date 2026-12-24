import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { Check, Circle, CircleAlert } from "lucide-react-native";
import { ActivityIndicator, View } from "react-native";
import { useCSSVariable } from "uniwind";

export type StepState = "done" | "now" | "next" | "failed";

/**
 * What a long piece of work takes, as rows that fill in while the server reports each step: an
 * empty circle until it runs, a spinner while it does, then a check, or a warning when it failed.
 */
export function StepList({
  steps,
}: {
  steps: readonly { id: string; label: string; state: StepState }[];
}) {
  const ink = String(useCSSVariable("--color-ink"));
  return (
    <View accessibilityRole="list">
      {steps.map(({ id, label, state }, index) => (
        <View key={id}>
          {index > 0 ? <View className="h-px bg-line" /> : null}
          <View
            testID={`step-${id}-${state}`}
            accessible
            accessibilityLabel={label}
            accessibilityState={{ busy: state === "now", checked: state === "done" }}
            className="min-h-11 flex-row items-center gap-3 py-2.5"
          >
            <View className="size-5 items-center justify-center">
              {state === "now" ? (
                <ActivityIndicator size="small" color={ink} />
              ) : state === "done" ? (
                <Icon icon={Check} tone="success" />
              ) : state === "failed" ? (
                <Icon icon={CircleAlert} tone="danger" />
              ) : (
                <Icon icon={Circle} size={14} tone="ink-3" />
              )}
            </View>
            <Text
              size="subhead"
              strong={state === "now"}
              tone={state === "next" ? "ink-2" : "ink"}
              className="flex-1"
            >
              {label}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}
