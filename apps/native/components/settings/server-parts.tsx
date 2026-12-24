import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { MONO } from "@/components/chat/markdown";

import { StatusDot, type StatusTone } from "./frame";

/** A place in a list group for words and controls that make no row. */
export function Block({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View testID={testID} className="gap-3 px-4 py-3">
      {children}
    </View>
  );
}

/** A row with a title and more than one line to read under it, its dot saying how bad it is. */
export function NoteRow({
  title,
  tone,
  children,
  testID,
}: {
  title: string;
  tone?: StatusTone;
  children?: ReactNode;
  testID?: string;
}) {
  return (
    <View testID={testID} className="min-h-12 justify-center gap-1 px-4 py-3">
      <View className="flex-row items-center gap-2">
        {tone ? <StatusDot tone={tone} /> : null}
        <Text size="subhead" className="flex-1">
          {title}
        </Text>
      </View>
      {typeof children === "string" ? (
        <Text size="footnote" tone="ink-2">
          {children}
        </Text>
      ) : (
        children
      )}
    </View>
  );
}

/** Text a tool wrote, in its own typeface, to be read and copied. */
export function ToolText({ children }: { children: string }) {
  return (
    <Text size="caption" tone="ink-2" selectable style={MONO}>
      {children}
    </Text>
  );
}

/** What few people need to read, folded away: a tool's own words, technical and English. */
export function Folded({ label, text, testID }: { label: string; text: string; testID?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View className="rounded-lg bg-fill-1 px-3">
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((now) => !now)}
        className="min-h-11 flex-row items-center gap-2 active:opacity-60"
      >
        <Text size="footnote" tone="ink-2" strong className="flex-1">
          {label}
        </Text>
        <Icon icon={open ? ChevronUp : ChevronDown} size={14} tone="ink-3" />
      </Pressable>
      {open ? (
        <ScrollView nestedScrollEnabled className="mb-3 max-h-72">
          <ToolText>{text}</ToolText>
        </ScrollView>
      ) : null}
    </View>
  );
}

export function Spinner() {
  const ink = String(useCSSVariable("--color-ink"));
  return <ActivityIndicator size="small" color={ink} />;
}

/** Whether an address answers only on the server's own computer, where a phone cannot open it. */
export function isLoopback(origin: string): boolean {
  const { hostname } = new URL(origin);
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.startsWith("127.") ||
    hostname === "[::1]"
  );
}
