import type { LucideIcon } from "lucide-react-native";
import { ActivityIndicator, type PressableProps, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { Icon, type IconTone } from "./icon";
import { Pressable } from "./pressable";
import { Text } from "./text";

type Tone = Extract<IconTone, "ink" | "ink-2" | "danger" | "accent-ink" | "danger-ink">;

const VARIANT = {
  /** The one main action: the ink, solid. */
  primary: { box: "bg-accent", tone: "accent-ink" },
  /** Every other labelled action. */
  secondary: { box: "bg-fill-2", tone: "ink" },
  /** A text action beside a main one (Not now, Skip). */
  quiet: { box: "", tone: "ink-2" },
  /** The press that destroys, as a confirmation's own button. */
  danger: { box: "bg-danger", tone: "danger-ink" },
  /** A press toward a destructive end that a confirmation or an undo follows. */
  quietDanger: { box: "", tone: "danger" },
} as const satisfies Record<string, { box: string; tone: Tone }>;

const SIZE = {
  sm: { box: "min-h-control-sm px-3 py-1", text: "footnote", slop: 6 },
  md: { box: "min-h-control-md px-4 py-2", text: "subhead", slop: 0 },
  lg: { box: "min-h-control-lg px-5 py-2.5", text: "body", slop: 0 },
} as const;

/**
 * A button with words, a pill as tall as its words need. `busy` puts a spinner in place of the icon
 * and takes no press; `lg` is as wide as its column. `sm` reaches 44 px with an invisible margin.
 */
export function Button({
  children,
  variant = "secondary",
  size = "md",
  icon,
  busy = false,
  disabled = false,
  ...props
}: Omit<PressableProps, "children" | "style" | "className" | "disabled"> & {
  children: string;
  variant?: keyof typeof VARIANT;
  size?: keyof typeof SIZE;
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
}) {
  const { box, tone } = VARIANT[variant];
  const { box: room, text, slop } = SIZE[size];
  const spinner = useCSSVariable(`--color-${tone}`);
  return (
    <Pressable
      hitSlop={slop}
      disabled={disabled || busy}
      // Android says the state alone for a busy button that has no name of its own.
      accessibilityLabel={children}
      accessibilityState={{ busy, disabled: disabled || busy }}
      className={`flex-row items-center justify-center gap-2 rounded-full ${box} ${room}`}
      {...props}
    >
      {busy ? (
        <ActivityIndicator size="small" color={String(spinner)} />
      ) : icon ? (
        <Icon icon={icon} size={size === "lg" ? 18 : 16} tone={tone} />
      ) : null}
      <Text size={text} tone={tone} strong className="shrink text-center">
        {children}
      </Text>
    </Pressable>
  );
}

const DISC = {
  quiet: { box: "", tone: "ink-2" },
  filled: { box: "bg-fill-2", tone: "ink" },
  soft: { box: "bg-fill-1", tone: "ink" },
  primary: { box: "bg-accent", tone: "accent-ink" },
  /** A white disc on the grey ground: Back and the actions of a page's bar. */
  raised: { box: "bg-elevated shadow-card", tone: "ink" },
} as const satisfies Record<string, { box: string; tone: Tone }>;

/** A round 44 px button that holds one icon; `label` is its name. */
export function IconButton({
  icon,
  label,
  variant = "quiet",
  disabled = false,
  ...props
}: Omit<PressableProps, "children" | "style" | "className" | "disabled"> & {
  icon: LucideIcon;
  label: string;
  variant?: keyof typeof DISC;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      className={`size-control-md items-center justify-center rounded-full ${DISC[variant].box}`}
      {...props}
    >
      <Icon icon={icon} size={20} tone={DISC[variant].tone} />
    </Pressable>
  );
}

/** A page's main action beside its large title: the ink pill with its icon on a lime disc. */
export function MainAction({
  children,
  icon,
  ...props
}: Omit<PressableProps, "children" | "style" | "className"> & {
  children: string;
  icon: LucideIcon;
}) {
  return (
    <Pressable
      className="min-h-control-md flex-row items-center gap-3 rounded-full bg-accent ps-4.5 pe-1.25"
      {...props}
    >
      <Text size="subhead" tone="accent-ink" strong className="shrink">
        {children}
      </Text>
      <View className="size-8.5 items-center justify-center rounded-full bg-highlight">
        <Icon icon={icon} tone="highlight-ink" />
      </View>
    </Pressable>
  );
}
