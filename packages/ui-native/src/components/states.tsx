import { useTranslation } from "@novogent/i18n";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Button } from "./button";
import { Icon } from "./icon";
import { Card } from "./list";
import { Text } from "./text";

/** Loading rows in the shape of a list group, shown 120 ms into a load so a fast one never flashes. */
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  const { t } = useTranslation();
  return (
    <Animated.View
      entering={FadeIn.delay(120).duration(220)}
      accessible
      accessibilityLabel={t("common.loading")}
      accessibilityState={{ busy: true }}
    >
      <Card>
        {Array.from({ length: rows }, (_, index) => (
          <View key={index} className="min-h-13 flex-row items-center gap-3 px-4 py-2.5">
            <View className="size-8 rounded-lg bg-fill-2" />
            <View className="flex-1 gap-2">
              <View className="h-3 w-2/5 rounded-full bg-fill-2" />
              <View className="h-2.5 w-3/5 rounded-full bg-fill-1" />
            </View>
          </View>
        ))}
      </Card>
    </Animated.View>
  );
}

/** What failed, in the person's words, and the one way forward. */
export function LoadError({
  message,
  onRetry,
  retry,
  action,
  art,
}: {
  message: string;
  onRetry: () => void;
  /** Another way on, beside the retry. */
  action?: ReactNode;
  /** The retry's words, when "Try again" is not what it does. */
  retry?: string;
  /** The face of the Bot it is about. */
  art?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Card className="items-center gap-3 px-5 py-10">
      {art}
      <Text
        size="subhead"
        tone="ink-2"
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        className="max-w-80 text-center"
      >
        {message}
      </Text>
      <View className="flex-row flex-wrap justify-center gap-2">
        <Button onPress={onRetry}>{retry ?? t("common.retry")}</Button>
        {action}
      </View>
    </Card>
  );
}

/** What `Loaded` needs of a query, which the caller's query library answers. */
interface Read<T> {
  isPending: boolean;
  isError: boolean;
  error?: unknown;
  data: T | undefined;
  refetch: () => unknown;
}

/** Whether the server keeps what was asked for to the owners. */
const isForbidden = (error: unknown) =>
  error instanceof Object && "code" in error && error.code === "FORBIDDEN";

/**
 * A query's outcomes: loading rows, what failed with a retry, or the data drawn. What the person
 * has no right to read says so, with nothing to retry.
 */
export function Loaded<T>({
  query,
  failed,
  rows = 3,
  children,
}: {
  query: Read<T>;
  /** What failed, in the person's words. */
  failed: string;
  rows?: number;
  children: (data: T) => ReactNode;
}) {
  const { t } = useTranslation();
  if (isForbidden(query.error)) return <EmptyState title={t("common.ownerOnly")} />;
  if (query.data !== undefined) return children(query.data);
  if (query.isPending) return <ListSkeleton rows={rows} />;
  return <LoadError message={failed} onRetry={() => void query.refetch()} />;
}

/** An empty or settled place: a picture, a title, a line of what to do, and the action that does it. */
export function EmptyState({
  art,
  title,
  body,
  action,
}: {
  art?: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <Card className="items-center gap-3 px-5 py-10">
      {art}
      <Text strong className="text-center">
        {title}
      </Text>
      {body ? (
        <Text size="subhead" tone="ink-2" className="max-w-80 text-center">
          {body}
        </Text>
      ) : null}
      {action}
    </Card>
  );
}

const TONE = {
  info: { box: "bg-fill-1", icon: "ink-2" },
  warning: { box: "bg-warning-soft", icon: "warning" },
  danger: { box: "bg-danger-soft", icon: "danger" },
} as const;

/** A short notice in the page's flow, with an optional action under it. `danger` is announced. */
export function Notice({
  tone = "info",
  icon,
  action,
  children,
}: {
  tone?: keyof typeof TONE;
  icon: LucideIcon;
  action?: ReactNode;
  children: string;
}) {
  return (
    <View className={`gap-3 rounded-xl px-4 py-3 ${TONE[tone].box}`}>
      <View
        accessible
        accessibilityRole={tone === "danger" ? "alert" : undefined}
        accessibilityLabel={children}
        className="flex-row items-start gap-3"
      >
        <Icon icon={icon} tone={TONE[tone].icon} />
        <Text size="subhead" className="flex-1">
          {children}
        </Text>
      </View>
      {action ? <View className="ms-8 items-start">{action}</View> : null}
    </View>
  );
}
