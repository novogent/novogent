import type { Routine } from "@novogent/api/schemas/routines";
import {
  dateFormat,
  draftClock,
  draftClocks,
  draftInstant,
  messageClock,
  type RoutineDraft,
  zoneLabel,
} from "@novogent/core";
import { useCompanyZone } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { Choices } from "./controls";

/**
 * Whose clock the time above is on: the workspace's, the reader's, or the one an edited routine
 * has, with what that time is on the other. Nothing while they all show the same time. The hour
 * stays as written; the clock it is read on changes.
 */
export function ClockChoice({
  draft,
  routine,
  onChange,
}: {
  draft: RoutineDraft;
  routine?: Routine;
  onChange: (zone: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const company = useCompanyZone();
  const now = Date.now();
  const clocks = draftClocks(draft, company, now, routine);
  const mine = clocks.find((each) => each.whose === "mine");
  if (!mine) return null;
  const picked = clocks.find((each) => each.zone === draft.zone) ?? mine;
  const other = draftClock(draft, now, routine);
  const elsewhere = clocks.find((each) => each.zone !== null && each !== mine);
  const theirs = () =>
    elsewhere?.zone
      ? t("routines.form.yourClock", {
          zone: zoneLabel(elsewhere.zone, now),
          time: dateFormat(i18n.language, {
            hour: "numeric",
            minute: "2-digit",
            timeZone: elsewhere.zone,
          }).format(draftInstant(draft, now)),
        })
      : null;
  // A line of the person's own has no one time to compare.
  const note =
    picked.whose === "bot"
      ? t("routines.form.botClock")
      : draft.kind === "cron"
        ? null
        : other && other !== "bot"
          ? t("routines.form.otherClock", {
              zone: other.city,
              time: messageClock(other.at, i18n.language),
            })
          : theirs();
  return (
    <View testID="clock-choice" className="gap-2">
      <Choices
        label={t("routines.form.clock.label")}
        value={picked.whose}
        onChange={(whose) => {
          const zone = clocks.find((each) => each.whose === whose)?.zone;
          if (zone) onChange(zone);
        }}
        options={clocks.map(({ whose, city }) => ({
          value: whose,
          label: t(`routines.form.clock.${whose}`, { zone: city }),
        }))}
      />
      {note ? (
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
    </View>
  );
}
