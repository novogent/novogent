import type { PlanItem } from "@novogent/api/schemas/chat";
import { useTranslation } from "@novogent/i18n";
import { Icon, type IconTone } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { Check, Circle, CircleDot, type LucideIcon, Minus } from "lucide-react-native";
import { memo } from "react";
import { View } from "react-native";

const STATUS = {
  completed: { icon: Check, tone: "success", said: "chat.plan.completed" },
  in_progress: { icon: CircleDot, tone: "ink", said: "chat.plan.inProgress" },
  cancelled: { icon: Minus, tone: "ink-2", said: "chat.plan.cancelled" },
  pending: { icon: Circle, tone: "ink-2", said: "chat.plan.pending" },
} as const satisfies Record<PlanItem["status"], { icon: LucideIcon; tone: IconTone; said: string }>;

/** The plan a Bot keeps for the turn; items tick off in place as Hermes reports them. */
export const PlanCard = memo(function PlanCard({ items }: { items: PlanItem[] }) {
  const { t } = useTranslation();
  const done = items.filter((item) => item.status === "completed").length;
  return (
    <View testID="plan-card" className="gap-2 rounded-3xl bg-elevated p-4 shadow-card">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text size="subhead" strong accessibilityRole="header" className="shrink">
          {t("chat.plan.title")}
        </Text>
        <Text size="footnote" tone="ink-2">
          {t("chat.plan.progress", { done, total: items.length })}
        </Text>
      </View>
      {items.map((item) => {
        const { icon, tone, said } = STATUS[item.status];
        const past = item.status === "completed" || item.status === "cancelled";
        return (
          <View
            key={item.id}
            accessible
            accessibilityLabel={`${item.text} · ${t(said)}`}
            className="flex-row items-start gap-2.5"
          >
            <View className="pt-0.5">
              <Icon icon={icon} size={16} tone={tone} />
            </View>
            <Text
              size="subhead"
              tone={past ? "ink-2" : "ink"}
              strong={item.status === "in_progress"}
              className={`flex-1 ${item.status === "cancelled" ? "line-through" : ""}`}
            >
              {item.text}
            </Text>
          </View>
        );
      })}
    </View>
  );
});
