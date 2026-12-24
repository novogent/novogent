import type { ComponentRef, Ref } from "react";
import { Text as NativeText, type TextProps as NativeTextProps } from "react-native";

import { MOST_GROWTH } from "../large-text";

const ROLE = {
  tab: "font-strong text-tab",
  caption: "font-regular text-caption",
  footnote: "font-regular text-footnote",
  subhead: "font-regular text-subhead",
  body: "font-regular text-body",
  title: "font-heading text-title",
  headline: "font-heading text-headline",
  large: "font-heading text-large",
  figure: "font-regular text-figure",
} as const;

/** How far the largest roles grow: past this their longer words break. */
const MOST: Partial<Record<keyof typeof ROLE, number>> = {
  large: 1.7,
  figure: 1.7,
};

const TONE = {
  ink: "text-ink",
  "ink-2": "text-ink-2",
  "ink-3": "text-ink-3",
  danger: "text-danger",
  warning: "text-warning",
  "accent-ink": "text-accent-ink",
  "danger-ink": "text-danger-ink",
  "highlight-ink": "text-highlight-ink",
} as const;

export type TextTone = keyof typeof TONE;

export interface TextProps extends NativeTextProps {
  /** The role in the type scale, which carries size, line height and tracking. */
  size?: keyof typeof ROLE;
  tone?: TextTone;
  /** The medium weight, for a label or a name in a role that is regular. */
  strong?: boolean;
  /** For moving a screen reader's focus to these words. */
  ref?: Ref<ComponentRef<typeof NativeText>>;
}

/**
 * Every word the app draws. It grows with the phone's text size; a heading is announced as one with
 * `accessibilityRole="header"`.
 */
export function Text({ size = "body", tone = "ink", strong, className, ...props }: TextProps) {
  return (
    <NativeText
      maxFontSizeMultiplier={MOST[size] ?? MOST_GROWTH}
      className={`${ROLE[size]} ${TONE[tone]} ${strong ? "font-strong" : ""} ${className ?? ""}`}
      {...props}
    />
  );
}

/** Words whose look the caller sets whole, as in a reply's formatted text, with the same limit. */
export function RawText(props: NativeTextProps) {
  return <NativeText maxFontSizeMultiplier={MOST_GROWTH} {...props} />;
}
