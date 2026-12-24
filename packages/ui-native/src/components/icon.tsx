import type { LucideIcon } from "lucide-react-native";
import { useCSSVariable } from "uniwind";

const TONE = {
  ink: "--color-ink",
  "ink-2": "--color-ink-2",
  "ink-3": "--color-ink-3",
  danger: "--color-danger",
  warning: "--color-warning",
  success: "--color-success",
  "accent-ink": "--color-accent-ink",
  "danger-ink": "--color-danger-ink",
  /** The current place on the menu's black. */
  highlight: "--color-highlight",
  "highlight-ink": "--color-highlight-ink",
} as const;

export type IconTone = keyof typeof TONE;

/** An icon in a colour of the tokens. It is decoration: the control around it carries the name. */
export function Icon({
  icon: Drawing,
  size = 18,
  tone = "ink",
}: {
  icon: LucideIcon;
  size?: number;
  tone?: IconTone;
}) {
  return (
    <Drawing
      size={size}
      color={String(useCSSVariable(TONE[tone]))}
      strokeWidth={2}
      accessible={false}
    />
  );
}
