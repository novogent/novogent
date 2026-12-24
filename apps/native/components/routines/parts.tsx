import type { Routine, RoutineList } from "@novogent/api/schemas/routines";
import type { GalleryKey } from "@novogent/core";
import { useBotOf } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Select } from "@novogent/ui-native/components/select";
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

import { useBotOptions } from "@/components/bot-options";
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

/** Where the check of a routine's last run stands, and what the Bot that checked it wrote. */
export function ReportNote({ report }: { report: NonNullable<Routine["report"]> }) {
  const { t } = useTranslation();
  const { name } = useBotOf(report.by);
  return (
    <View
      testID={`report-${report.status}`}
      accessible
      className="gap-0.5 rounded-xl bg-fill-1 px-3.5 py-3"
    >
      <Text size="footnote" strong>
        {t(`routines.detail.report.${report.status}`, { name })}
      </Text>
      {report.note ? (
        <Text size="footnote" tone="ink-2">
          {report.note}
        </Text>
      ) : null}
    </View>
  );
}

/** Who checks a routine's results: the Bot above when something goes wrong, or one Bot every time. */
export function CheckerChoice({
  botId,
  botName,
  value,
  onChange,
}: {
  botId: string;
  botName: string;
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const others = useBotOptions(
    roster.rows.flatMap((row) => (row.bot && row.id !== botId ? [row.bot] : [])),
  );
  return (
    <View className="gap-1.5">
      <Select
        testID="routine-checker"
        label={t("routines.form.checker.label")}
        value={value ?? ""}
        options={[{ value: "", label: t("routines.form.checker.above") }, ...others]}
        onChange={(next) => onChange(next || null)}
      />
      <Text size="footnote" tone="ink-2">
        {value
          ? t("routines.form.checker.everyNote")
          : t("routines.form.checker.aboveNote", { name: botName })}
      </Text>
    </View>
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
