import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";

/** A line that opens what stands under it. */
export function Fold({
  title,
  children,
  testID,
}: {
  title: string;
  children: ReactNode;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        className="min-h-control-md flex-row items-center justify-between gap-3 py-2"
      >
        <Text size="subhead" strong className="shrink">
          {title}
        </Text>
        <Icon icon={open ? ChevronUp : ChevronDown} tone="ink-3" />
      </Pressable>
      {open ? <View className="pb-3">{children}</View> : null}
    </View>
  );
}
