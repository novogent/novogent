import type { NotificationsOverview } from "@novogent/api/schemas/notifications";
import {
  DEFAULT_QUIET,
  useApi,
  useDeviceState,
  useMinutesClock,
  useNoteBots,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, BellRing, Bot as BotIcon, EyeOff, Moon } from "lucide-react-native";
import { useState } from "react";
import { Linking, Platform, View } from "react-native";

import { TimeField } from "@/components/time-field";
import { go } from "@/lib/go";
import { carrier } from "@/lib/push-carrier";

import { CallChoicesList } from "./calls";
import { useNotificationChoices } from "./use-choices";

type ChoicesState = ReturnType<typeof useNotificationChoices>;

/**
 * Settings, Notifications: whether this phone gets them (or why it cannot), whether Bots may call,
 * and, once something reaches the person, the choices that hold on all their devices: hidden text
 * and quiet hours here, which Bots notify on their own page, and the devices, each on its page.
 */
export function NotificationSettings() {
  const { t } = useTranslation();
  const choices = useNotificationChoices();
  const { overview, push } = choices;
  return (
    <>
      <ThisPhone choices={choices} />
      {overview.isPending ? (
        <ListSkeleton rows={2} />
      ) : overview.isError ? (
        <LoadError
          message={t("notifications.settings.loadError")}
          onRetry={() => void overview.refetch()}
        />
      ) : (
        <>
          <CallChoicesList calls={choices.shownCalls(overview.data.calls)} choices={choices} />
          {overview.data.devices.length > 0 || push.state === "on" || overview.data.calls.on ? (
            <Choices overview={overview.data} choices={choices} />
          ) : null}
        </>
      )}
      <ChoicesFailed choices={choices} />
    </>
  );
}

/** Says under the choices that the last change was not kept. */
export function ChoicesFailed({ choices }: { choices: ChoicesState }) {
  const { t } = useTranslation();
  return choices.failed ? (
    <Text size="footnote" tone="danger" accessibilityRole="alert" className="px-1">
      {t("notifications.settings.failed")}
    </Text>
  ) : null;
}

/** The switch for this phone, or what stands in its way. */
function ThisPhone({ choices }: { choices: ChoicesState }) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<boolean | null>(null);
  const { push, device, overview } = choices;
  const { state } = push;

  if (state === "unsupported")
    return (
      <ListGroup title={t("notifications.settings.title")}>
        <Row
          testID="notifications-unavailable"
          leading={<Tile icon={BellOff} />}
          title={t("notifications.settings.toggle")}
          subtitle={t("phone.settings.notifyUnsupported")}
        />
      </ListGroup>
    );

  // Another device can have turned this one off, or removed it, on the server.
  const on = pending ?? (state === "on" && (!device || overview.data?.device.enabled !== false));
  const refused = state === "refused";
  // Nothing reaches the closed app: this build names no relay, or the sign-up there failed so far.
  const whileOpen = Platform.OS === "ios" && (!carrier || (on && pending === null && !device));
  const change = async (next: boolean) => {
    if (pending !== null) return;
    setPending(next);
    await (next ? push.turnOn() : push.turnOff());
    setPending(null);
    await queryClient.invalidateQueries({ queryKey: orpc.notifications.key() });
  };

  return (
    <ListGroup
      title={t("notifications.settings.title")}
      footer={
        refused
          ? t("phone.push.blocked")
          : t(whileOpen ? "phone.settings.notifyWhileOpen" : "phone.settings.notifyAlways")
      }
    >
      <Row
        testID="notifications-device"
        leading={<Tile icon={refused ? BellOff : Bell} />}
        title={t("notifications.settings.toggle")}
        trailing={
          <Switch
            testID="notifications-switch"
            checked={on}
            onCheckedChange={(next) => void change(next)}
            label={t("notifications.settings.toggle")}
            disabled={refused}
            busy={pending !== null || state === "loading"}
          />
        }
      />
      {refused ? (
        <Row
          testID="notifications-phone-settings"
          title={t("phone.settings.openPhoneSettings")}
          opens
          onPress={() => void Linking.openSettings()}
        />
      ) : null}
      {on && pending === null && device ? <TestNote device={device} /> : null}
    </ListGroup>
  );
}

/** Sends this phone one note, and says under its name what became of it. */
function TestNote({ device }: { device: string }) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const test = useMutation(orpc.notifications.test.mutationOptions());
  return (
    <Row
      testID="notifications-test"
      leading={<Tile icon={BellRing} />}
      title={t("notifications.settings.test")}
      subtitle={
        test.isError || test.data?.sent === false
          ? t("notifications.settings.testFailed")
          : test.data
            ? t("notifications.settings.testSent")
            : t("notifications.settings.testNote")
      }
      trailing={
        <Button size="sm" busy={test.isPending} onPress={() => test.mutate({ device })}>
          {t("notifications.settings.testSend")}
        </Button>
      }
    />
  );
}

function Choices({
  overview,
  choices,
}: {
  overview: NotificationsOverview;
  choices: ChoicesState;
}) {
  const { t } = useTranslation();
  const bots = useNoteBots();
  // Bots chosen for that still exist; a deleted Bot's choice stays stored but counts for nothing.
  const chosen = (bots.data ?? []).filter((bot) =>
    Object.hasOwn(overview.bots.bots, bot.id),
  ).length;
  const quiet = overview.quietHours;
  const show = useMinutesClock();
  const stateOf = useDeviceState();

  return (
    <>
      <ListGroup>
        <Row
          leading={<Tile icon={EyeOff} />}
          title={t("notifications.settings.hide")}
          subtitle={t("notifications.settings.hideNote")}
          trailing={
            <Switch
              testID="notifications-hide"
              checked={overview.hideContent}
              onCheckedChange={choices.hideContent}
              label={t("notifications.settings.hide")}
            />
          }
        />
        <Row
          leading={<Tile icon={Moon} />}
          title={t("notifications.settings.quiet")}
          subtitle={
            quiet
              ? t("notifications.settings.quietOn", {
                  start: show(quiet.start),
                  end: show(quiet.end),
                })
              : t("notifications.settings.quietOff")
          }
          trailing={
            <Switch
              testID="notifications-quiet"
              checked={quiet !== null}
              onCheckedChange={(next) => choices.quietHours(next ? DEFAULT_QUIET : null)}
              label={t("notifications.settings.quiet")}
            />
          }
        />
        {quiet ? (
          <QuietTimes
            start={quiet.start}
            end={quiet.end}
            onChange={(start, end) => choices.quietHours({ start, end })}
          />
        ) : null}
      </ListGroup>

      <ListGroup title={t("notifications.settings.bots")}>
        <Row
          testID="notifications-bots"
          leading={<Tile icon={BotIcon} />}
          title={t("notifications.settings.botsTitle")}
          subtitle={t("notifications.settings.botsSummary", {
            level: t(`notifications.settings.levels.${overview.bots.default}`),
          })}
          detail={
            chosen > 0 ? t("notifications.settings.botsChosen", { count: chosen }) : undefined
          }
          opens
          onPress={() => go("/settings/notifications/bots")}
        />
      </ListGroup>

      {overview.devices.length > 0 ? (
        <ListGroup
          title={t("notifications.settings.devices")}
          footer={t("notifications.settings.devicesNote")}
        >
          {overview.devices.map((device) => {
            const state = stateOf(device);
            return (
              <Row
                key={device.id}
                testID={`notifications-device-${device.id}`}
                title={device.label || t("notifications.settings.unknownDevice")}
                subtitle={
                  device.current ? `${t("notifications.settings.thisDevice")} · ${state}` : state
                }
                opens
                onPress={() =>
                  go(`/settings/notifications/devices/${encodeURIComponent(device.id)}`)
                }
              />
            );
          })}
        </ListGroup>
      ) : null}
    </>
  );
}

/** The two ends of the quiet hours, on the person's own clock, to the minute. */
function QuietTimes({
  start,
  end,
  onChange,
}: {
  start: number;
  end: number;
  onChange: (start: number, end: number) => void;
}) {
  const { t } = useTranslation();
  const ends = [
    {
      id: "quiet-start",
      label: t("notifications.settings.from"),
      minutes: start,
      pick: (minutes: number) => minutes !== end && onChange(minutes, end),
    },
    {
      id: "quiet-end",
      label: t("notifications.settings.to"),
      minutes: end,
      pick: (minutes: number) => minutes !== start && onChange(start, minutes),
    },
  ];
  return (
    <View className="flex-row flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
      {ends.map(({ id, label, minutes, pick }) => (
        <View key={id} className="flex-row items-center gap-2">
          <Text size="subhead" tone="ink-2">
            {label}
          </Text>
          <TimeField testID={id} label={label} minutes={minutes} onChange={pick} />
        </View>
      ))}
    </View>
  );
}
