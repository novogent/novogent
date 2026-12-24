import { Check, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react-native";
import { Children, type ReactNode } from "react";
import { I18nManager, Pressable, View } from "react-native";

import { useLargeText } from "../large-text";
import { Icon } from "./icon";
import { Text, type TextTone } from "./text";

/** A titled group of rows on a white card, with a separator between them and a footnote under it. */
export function ListGroup({
  title,
  aside,
  footer,
  children,
}: {
  title?: string;
  /** What stands at the title's end: a count, or a small button. */
  aside?: ReactNode;
  footer?: string;
  children: ReactNode;
}) {
  return (
    <View className="gap-1.5">
      {title ? (
        <View className="flex-row items-center justify-between gap-3 px-1">
          <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="shrink">
            {title}
          </Text>
          {typeof aside === "string" ? (
            <Text size="footnote" tone="ink-2" className="shrink">
              {aside}
            </Text>
          ) : (
            aside
          )}
        </View>
      ) : null}
      <Card>
        {Children.toArray(children).map((row, index) => (
          <View key={index}>
            {index > 0 ? <View className="mx-4 h-px bg-line" /> : null}
            {row}
          </View>
        ))}
      </Card>
      {footer ? (
        <Text size="footnote" tone="ink-2" className="px-1">
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

/** The white surface on the grey ground that holds everything grouped. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  // `py-1` is for rows. The stylesheet sorts it after every `p-*`, so it would win over a caller's.
  const rows = /(?:^|\s)p-/.test(className) ? "" : "py-1";
  return (
    <View className={`overflow-hidden rounded-3xl bg-elevated shadow-card ${rows} ${className}`}>
      {children}
    </View>
  );
}

/** The faint square that holds a row's icon. */
export function Tile({ icon }: { icon: LucideIcon }) {
  return (
    <View className="size-8 items-center justify-center rounded-lg bg-fill-1">
      <Icon icon={icon} />
    </View>
  );
}

/**
 * One row of a group. With `onPress` it is a button: a chevron says it opens a page, a check that it
 * is the chosen one of its list. A row that only shows something takes its control in `trailing`.
 */
export function Row({
  title,
  subtitle,
  subtitleTone = "ink-2",
  detail,
  leading,
  trailing,
  chosen,
  danger = false,
  disabled = false,
  opens = false,
  beside,
  onPress,
  testID,
}: {
  title: string;
  subtitle?: string;
  /** `warning` for a line that asks for attention. */
  subtitleTone?: TextTone;
  /** A short value at the row's end. */
  detail?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Set in a list of choices: whether this is the chosen one. */
  chosen?: boolean;
  danger?: boolean;
  disabled?: boolean;
  /** The press goes to another page. */
  opens?: boolean;
  /** A switch or button of its own at the end of a row that is pressed, such as one that opens. */
  beside?: ReactNode;
  onPress?: () => void;
  testID?: string;
}) {
  const large = useLargeText();
  const words = (
    <View className={large ? "self-stretch" : "flex-1"}>
      <Text size="subhead" tone={danger ? "danger" : "ink"}>
        {title}
      </Text>
      {subtitle ? (
        <Text size="footnote" tone={subtitleTone}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
  const value = detail ? (
    <Text size="footnote" tone="ink-2" className={large ? "" : "max-w-[45%]"}>
      {detail}
    </Text>
  ) : null;
  const end = (
    <>
      {trailing}
      {chosen ? <Icon icon={Check} /> : null}
      {opens ? (
        <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={16} tone="ink-3" />
      ) : null}
    </>
  );
  const content = large ? (
    <>
      {leading || trailing || chosen || opens ? (
        <View className="flex-row items-center gap-3 self-stretch">
          {leading}
          <View className="flex-1" />
          {end}
        </View>
      ) : null}
      {words}
      {value}
    </>
  ) : (
    <>
      {leading}
      {words}
      {value}
      {end}
    </>
  );
  const box = `min-h-12 px-4 py-2 ${
    large ? "items-start justify-center gap-1" : "flex-row items-center gap-3"
  } ${disabled ? "opacity-50" : ""}`;
  if (!onPress)
    return (
      <View testID={testID} className={box}>
        {content}
      </View>
    );
  const pressed = (
    <Pressable
      testID={testID}
      accessibilityRole={chosen === undefined ? "button" : "radio"}
      accessibilityLabel={[title, subtitle, detail].filter(Boolean).join(", ")}
      accessibilityState={{ disabled, ...(chosen === undefined ? {} : { checked: chosen }) }}
      disabled={disabled}
      onPress={onPress}
      className={`${box} active:bg-fill-2`}
    >
      {content}
    </Pressable>
  );
  if (!beside) return pressed;
  // A control inside the button would be out of a screen reader's reach.
  return (
    <View className="flex-row items-center pe-4">
      <View className="flex-1">{pressed}</View>
      {beside}
    </View>
  );
}
