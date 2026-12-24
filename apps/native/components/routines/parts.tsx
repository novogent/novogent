import type { Routine, RoutineList } from "@novogent/api/schemas/routines";
import type { GalleryKey } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import {
  AlarmClock,
  Bell,
  Briefcase,
  CalendarCheck,
  CalendarClock,
  CookingPot,
  type LucideIcon,
  Newspaper,
  PenLine,
  Sunrise,
  TriangleAlert,
} from "lucide-react-native";
import { View } from "react-native";

import { PausedNotice } from "@/components/company/pause";
import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";

const PRESET_ICONS: Record<GalleryKey | "own", LucideIcon> = {
  "morning-brief": Sunrise,
  "custom-reminder": Bell,
  "news-digest": Newspaper,
  "workday-start": Briefcase,
  "weekly-review": CalendarCheck,
  "meal-plan": CookingPot,
  own: PenLine,
};

/** A routine's icon chip: a preset's own icon, or a clock for the rest. */
export function Glyph({
  preset,
  once = false,
  size = 40,
}: {
  preset?: GalleryKey | "own";
  once?: boolean;
  size?: 36 | 40;
}) {
  return (
    <View
      className={`items-center justify-center rounded-md bg-accent-soft ${size === 36 ? "size-9" : "size-10"}`}
    >
      <Icon icon={preset ? PRESET_ICONS[preset] : once ? CalendarClock : AlarmClock} size={20} />
    </View>
  );
}

/** A missing Bot leaves its scheduler's state unknown. */
export function RoutinesHeld({ list }: { list: RoutineList }) {
  const { t } = useTranslation();
  return (
    <>
      <PausedNotice />
      {list.offline.length ? <RoutinesUnavailable ids={list.offline} /> : null}
      {list.scheduler.running ? null : (
        <Notice tone="warning" icon={TriangleAlert}>
          {`${t("routines.stopped.title")}\n${t("routines.stopped.body")}`}
        </Notice>
      )}
    </>
  );
}

function RoutinesUnavailable({ ids }: { ids: string[] }) {
  const { t, i18n } = useTranslation();
  const { roster } = useShell();
  const machines = useBotMachines();
  const missing = new Set(ids);
  const names = roster.rows
    .filter((row) => missing.has(row.id))
    .map((row) => machines.get(row.id)?.botName ?? row.bot.name);
  return (
    <Notice tone="warning" icon={TriangleAlert}>
      {[
        t("routines.offline", { count: ids.length }),
        ...(names.length ? [joinList(names, i18n.language)] : []),
      ].join("\n")}
    </Notice>
  );
}

/** A failing routine, told once for the whole streak, with what to do about it. */
export function FailingNote({
  failing,
  botName,
}: {
  failing: NonNullable<Routine["failing"]>;
  botName: string;
}) {
  const { t } = useTranslation();
  return (
    <View
      testID={`failing-${failing.kind}`}
      accessible
      className="flex-row items-start gap-2.5 rounded-xl bg-warning-soft px-3.5 py-3"
    >
      <Icon icon={TriangleAlert} tone="warning" />
      <View className="flex-1 gap-0.5">
        <Text size="footnote" strong>
          {failing.kind === "delivery"
            ? t("routines.failing.delivery")
            : t("routines.failing.run", { count: failing.times })}
        </Text>
        {failing.reason ? (
          <Text size="footnote">{t("routines.failing.reason", { reason: failing.reason })}</Text>
        ) : null}
        <Text size="footnote" tone="ink-2">
          {t("routines.failing.help", { name: botName })}
        </Text>
      </View>
    </View>
  );
}
