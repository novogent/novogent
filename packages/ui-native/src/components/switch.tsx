import { Platform, Switch as NativeSwitch, View } from "react-native";
import { useCSSVariable } from "uniwind";

/**
 * On or off, as the phone's own switch in the ink. `busy` shows the new state while the change is on
 * its way and takes no press. `label` names what it switches.
 */
export function Switch({
  checked,
  onCheckedChange,
  label,
  disabled = false,
  busy = false,
  testID,
}: {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  busy?: boolean;
  testID?: string;
}) {
  const [on, off, thumb] = useCSSVariable([
    "--color-accent",
    "--color-fill-3",
    // The knob of a switch that is off has to show on its faint track in the dark too.
    checked ? "--color-elevated" : "--color-ink-3",
  ]);
  return (
    // iOS sets its switch at the start of a row unless something holds it.
    <View>
      <NativeSwitch
        testID={testID}
        value={checked}
        onValueChange={onCheckedChange}
        disabled={disabled || busy}
        hitSlop={8}
        accessibilityLabel={label}
        accessibilityState={{ checked, busy, disabled: disabled || busy }}
        trackColor={{ true: String(on), false: String(off) }}
        ios_backgroundColor={String(off)}
        thumbColor={checked || Platform.OS === "android" ? String(thumb) : undefined}
      />
    </View>
  );
}
