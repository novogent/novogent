import { planSummary, type PlanMeter } from "@novogent/core";
import {
  type AccountLimits,
  meterKey,
  urgentMeters,
  useAccountLimits,
  useMeterNote,
  useMeterOwner,
  useResetText,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { useHomeChoice } from "@/components/roster/home-choice";
import { go, type Path } from "@/lib/go";

import { homeSearch } from "./model-home";
import { Gauge, PlanWindows, sentence } from "./plan-line";

/** The limits of every connected account, on one computer or on all that are online. */
function useLimits(only?: string): AccountLimits[] {
  const { options } = useHomeChoice(only ?? "primary");
  return useAccountLimits(
    [...options.values()].filter(
      (home) => !home.disabled && (only === undefined || home.value === only),
    ),
  );
}

/** The page of a service on one computer. */
export const servicePath = (home: string, service: string): Path =>
  `/settings/models?${new URLSearchParams({ ...homeSearch(home), service }).toString()}`;

/**
 * Every connected account with each window of its own plan: how much is used, how much is left and
 * when it starts again. An account opens its service in Settings. Nothing shows without one.
 */
export function PlanLimits({ home }: { home?: string }) {
  const { t } = useTranslation();
  const all = useLimits(home);
  if (all.length === 0) return null;
  return (
    <ListGroup title={t("accounts.limits.title")}>
      {all.flatMap((limits) =>
        limits.meters.map((meter) => (
          <Meter key={meterKey(limits, meter)} limits={limits} meter={meter} />
        )),
      )}
    </ListGroup>
  );
}

function Meter({ limits, meter }: { limits: AccountLimits; meter: PlanMeter }) {
  const { service, reading, home } = limits;
  const note = useMeterNote()(meter, reading);
  const which = useMeterOwner()(limits, meter);
  return (
    <View testID={`plan-${service.id}`}>
      <Row
        title={service.name}
        subtitle={[...which, ...(note ? [note.words] : [])].join(" · ")}
        subtitleTone={note?.warm ? "warning" : "ink-2"}
        opens
        onPress={() => go(servicePath(home, service.id))}
      />
      {meter.windows.length > 0 ? (
        <View className="px-4 pt-1 pb-4">
          <PlanWindows windows={meter.windows} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * The same limits in the account's sheet: one row per account that has something to say, with its
 * tightest window. A row opens the service, which shows every window. `close` puts the sheet away
 * and then runs what it is given.
 */
export function PlanLimitsPanel({ close }: { close: (then: () => void) => void }) {
  const { t } = useTranslation();
  const rows = urgentMeters(useLimits());
  if (rows.length === 0) return null;
  return (
    <ListGroup title={t("accounts.limits.title")}>
      {rows.map(({ limits, meter }) => (
        <PanelRow key={meterKey(limits, meter)} limits={limits} meter={meter} close={close} />
      ))}
    </ListGroup>
  );
}

function PanelRow({
  limits,
  meter,
  close,
}: {
  limits: AccountLimits;
  meter: PlanMeter;
  close: (then: () => void) => void;
}) {
  const { t } = useTranslation();
  const resetText = useResetText();
  const note = useMeterNote()(meter, limits.reading);
  const which = useMeterOwner()(limits, meter);
  const { service, home } = limits;
  const tightest = planSummary(meter.windows);
  const low = tightest?.level === "low" || tightest?.level === "empty";
  // A low plan says when it starts again, any other which window is the tightest.
  const line =
    note?.warm || !tightest
      ? note?.words
      : low && tightest.reset
        ? sentence(resetText(tightest.reset))
        : tightest.period
          ? t(`accounts.window.${tightest.period}`)
          : undefined;
  return (
    <Row
      testID={`plan-panel-${service.id}`}
      title={[service.name, ...which].join(" · ")}
      subtitle={line}
      subtitleTone={note?.warm || !tightest ? "warning" : "ink-2"}
      trailing={
        tightest && !note?.warm ? (
          <View className="w-16 items-end gap-1">
            <Text size="footnote" strong className="tabular-nums">
              {t("accounts.window.left", { left: tightest.left })}
            </Text>
            <Gauge left={tightest.left} wide />
          </View>
        ) : undefined
      }
      onPress={() => close(() => go(servicePath(home, service.id)))}
    />
  );
}
