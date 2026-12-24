import { type Helper, type HelperNode, helperOut, helperSeconds, helperTree } from "@novogent/core";
import { helperDoing, useApi, useChatWords, useNow } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import {
  Check,
  ChevronDown,
  ChevronUp,
  CircleDashed,
  CircleStop,
  Square,
  Users,
  X,
} from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { botBubble } from "./bubbles";
import { Markdown } from "./markdown";

type Stop = (id: string) => Promise<void>;

/**
 * The helpers a Bot sent off, as one card: how many are back, and under it each one's task, what it
 * does now or came back with, and its time. The ones a helper sent off itself stand under it.
 */
export function HelperCards({ helpers, onStop }: { helpers: Helper[]; onStop: Stop }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  if (helpers.length === 0) return null;
  const back = helpers.filter((helper) => !helperOut(helper)).length;
  const count = t("chat.helpers.back", { done: back, count: helpers.length });
  return (
    <View testID="helpers" className={`${botBubble} w-full max-w-xl py-1`}>
      <Pressable
        testID="helpers-toggle"
        accessibilityLabel={`${t("chat.helpers.title")}, ${count}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        className="min-h-11 flex-row items-center gap-2.5"
      >
        <Icon icon={Users} tone="ink-2" />
        <Text size="footnote" strong numberOfLines={1} className="flex-1">
          {t("chat.helpers.title")}
        </Text>
        <Text size="footnote" tone="ink-2" style={{ fontVariant: ["tabular-nums"] }}>
          {count}
        </Text>
        <Icon icon={open ? ChevronUp : ChevronDown} size={16} tone="ink-3" />
      </Pressable>
      {open ? <HelperList helpers={helpers} onStop={onStop} /> : null}
    </View>
  );
}

/** The line that says the helpers came back; it opens what each one brought. */
export function HelpersBack({ helpers }: { helpers: Helper[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const failed = helpers.filter((helper) => helper.status === "failed").length;
  return (
    <View className="items-center gap-1">
      <Pressable
        testID="helpers-back"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        className="min-h-11 max-w-full flex-row items-center gap-2 px-3"
      >
        <Icon icon={Users} size={14} tone="ink-2" />
        <Text size="footnote" tone="ink-2" numberOfLines={2} className="shrink">
          {t("chat.wake.helpers")}
          {failed > 0 ? ` · ${t("chat.helpers.notDone", { count: failed })}` : null}
        </Text>
        <Icon icon={open ? ChevronUp : ChevronDown} size={16} tone="ink-3" />
      </Pressable>
      {open ? (
        <View className={`${botBubble} w-full max-w-xl py-1`}>
          <HelperList helpers={helpers} />
        </View>
      ) : null}
    </View>
  );
}

function HelperList({ helpers, onStop }: { helpers: Helper[]; onStop?: Stop }) {
  const now = useNow(helpers.some((helper) => helper.status === "running"));
  return (
    <View className="pb-1">
      {helperTree(helpers).map((node) => (
        <HelperRow key={node.helper.id} node={node} now={now} onStop={onStop} />
      ))}
    </View>
  );
}

function Status({ status }: { status: Helper["status"] }) {
  switch (status) {
    case "running":
      return <ActivityIndicator size="small" />;
    case "queued":
      return <Icon icon={CircleDashed} size={16} tone="ink-3" />;
    case "done":
      return <Icon icon={Check} size={16} tone="success" />;
    case "failed":
      return <Icon icon={X} size={16} tone="danger" />;
    default:
      return <Icon icon={CircleStop} size={16} tone="ink-2" />;
  }
}

function HelperRow({ node, now, onStop }: { node: HelperNode; now: number; onStop?: Stop }) {
  const words = useChatWords();
  const { t, duration } = words;
  const { tell } = useApi();
  const { helper, children } = node;
  const [open, setOpen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const out = helperOut(helper);
  const seconds = helperSeconds(helper, now);
  const result = !out && open ? helper.summary : undefined;
  return (
    <View>
      <View className="flex-row items-start gap-1">
        <View className="flex-1">
          <Pressable
            testID={`helper-${helper.id}`}
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen(!open)}
            className="min-h-11 flex-row items-start gap-2.5 py-1.5"
          >
            <View className="mt-0.5 size-5 items-center justify-center">
              <Status status={helper.status} />
            </View>
            <View className="flex-1">
              <Text size="footnote" strong numberOfLines={open ? undefined : 1}>
                {helper.goal}
              </Text>
              {result === undefined ? (
                <Text size="caption" tone="ink-2" numberOfLines={open ? undefined : 1}>
                  {helperDoing(helper, words)}
                </Text>
              ) : null}
            </View>
            {seconds !== undefined && seconds >= 1 ? (
              <Text
                size="caption"
                tone="ink-2"
                className="mt-0.5"
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {duration(Math.floor(seconds))}
              </Text>
            ) : null}
          </Pressable>
        </View>
        {out && onStop ? (
          <IconButton
            icon={Square}
            label={t("chat.helpers.stop")}
            disabled={stopping}
            onPress={() => {
              setStopping(true);
              onStop(helper.id)
                .catch(() => tell({ tone: "error", text: t("chat.helpers.stopFailed") }))
                .finally(() => setStopping(false));
            }}
          />
        ) : null}
      </View>
      {result ? (
        <View className="gap-1 ps-7 pb-2">
          {helper.status === "failed" ? (
            <Text size="footnote" tone="danger">
              {t("chat.helpers.failed")}
            </Text>
          ) : null}
          <Markdown text={result} />
        </View>
      ) : null}
      {children.length > 0 ? (
        <View className="ms-2 border-s border-line ps-4">
          {children.map((child) => (
            <HelperRow key={child.helper.id} node={child} now={now} onStop={onStop} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
