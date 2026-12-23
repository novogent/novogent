import type { NotificationsOverview } from "@novogent/api/schemas/notifications";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, BellRing, Bot as BotIcon, EyeOff, Moon } from "lucide-react";
import { useId, useState } from "react";

import { LinkRow, ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";
import { TimeField } from "@/components/time-field";
import { orpc } from "@/utils/orpc";

import { CallChoicesList } from "./calls";
import {
  android,
  appleDevice,
  isOn,
  noteLanguageOf,
  support,
  turnOff,
  turnOn,
  type DeviceState,
} from "./device";
import { useNotificationChoices } from "./use-choices";

/** Quiet hours a person switches on start here, on their own clock. */
const DEFAULT_QUIET = { start: 22 * 60, end: 7 * 60 };

/**
 * Settings → Notifications: whether this browser gets them (or why it cannot), whether Bots may
 * call, and, once the person has a device, runs the desktop app (whose own notes follow them) or
 * lets Bots call (which quiet hours hold back), the choices that hold
 * on all of them: hidden text and quiet hours here, which Bots notify on their own page, and the
 * devices, each opening its page to turn it off or give it its own Bot choices.
 */
export function NotificationSettings() {
  const { t } = useTranslation();
  const choices = useNotificationChoices();
  const { overview } = choices;
  return (
    <div className="space-y-8">
      <ThisDevice
        local={choices.local}
        serverOn={overview.data ? overview.data.device.enabled : undefined}
      />
      {overview.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={2} />
      ) : overview.isError ? (
        <LoadError
          message={t("notifications.settings.loadError")}
          retry={t("common.retry")}
          onRetry={() => void overview.refetch()}
        />
      ) : (
        <>
          <CallChoicesList calls={choices.shownCalls(overview.data.calls)} choices={choices} />
          {overview.data.devices.length > 0 || support === "desktop" || overview.data.calls.on ? (
            <Choices overview={overview.data} choices={choices} />
          ) : null}
        </>
      )}
      {choices.failed ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {t("notifications.settings.failed")}
        </p>
      ) : null}
    </div>
  );
}

const bell = (
  <Tile>
    <Bell />
  </Tile>
);

/** The switch for this browser, or what stands in its way. */
function ThisDevice({ local, serverOn }: { local: DeviceState; serverOn: boolean | undefined }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<boolean | null>(null);

  if (support !== "push") {
    const note =
      support === "desktop"
        ? t("notifications.settings.desktop")
        : support === "insecure"
          ? t("notifications.settings.insecure")
          : support === "home-screen"
            ? t(
                appleDevice === "pad"
                  ? "notifications.settings.homeScreenPad"
                  : "notifications.settings.homeScreenPhone",
              )
            : t("notifications.settings.unsupported");
    return (
      <ListGroup
        title={t("notifications.settings.title")}
        footer={support === "home-screen" ? t("notifications.settings.homeScreenSteps") : undefined}
      >
        <NoteRow title={t("notifications.settings.toggle")}>
          <span id="notifications-unavailable" data-reason={support}>
            {note}
          </span>
        </NoteRow>
      </ListGroup>
    );
  }

  const on = pending ?? (isOn(local) && serverOn !== false);
  const blocked = local.permission === "denied";
  const footer = blocked
    ? t("notifications.settings.blocked")
    : local.problem === "unreachable"
      ? t("notifications.settings.unreachable")
      : local.problem === "no-push"
        ? t("notifications.settings.noPush")
        : on && android
          ? `${t("notifications.settings.about")} ${t("notifications.settings.android")}`
          : t("notifications.settings.about");

  const change = async (next: boolean) => {
    if (pending !== null) return;
    setPending(next);
    if (next) {
      await turnOn(noteLanguageOf(i18n.language), t("notifications.settings.unknownDevice"));
    } else await turnOff();
    setPending(null);
    await queryClient.invalidateQueries({ queryKey: orpc.notifications.key() });
  };

  return (
    <ListGroup
      title={t("notifications.settings.title")}
      footer={
        <span
          id="notifications-note"
          role={blocked || local.problem ? "alert" : undefined}
          data-state={blocked ? "blocked" : (local.problem ?? (on ? "on" : "off"))}
        >
          {footer}
        </span>
      }
    >
      <Row
        id="notifications-device"
        icon={
          blocked ? (
            <Tile>
              <BellOff />
            </Tile>
          ) : (
            bell
          )
        }
        title={t("notifications.settings.toggle")}
        trailing={
          <Switch
            checked={on}
            onCheckedChange={(next) => void change(next)}
            label={t("notifications.settings.toggle")}
            disabled={blocked && !on}
            busy={pending !== null}
          />
        }
      />
      {on && pending === null && local.device ? <TestNote device={local.device} /> : null}
    </ListGroup>
  );
}

/** Sends this browser one note, and says under its name what became of it. */
function TestNote({ device }: { device: string }) {
  const { t } = useTranslation();
  const test = useMutation(orpc.notifications.test.mutationOptions());
  const state = test.isError || test.data?.sent === false ? "failed" : test.data ? "sent" : "idle";
  return (
    <Row
      id="notifications-test"
      icon={
        <Tile>
          <BellRing />
        </Tile>
      }
      title={t("notifications.settings.test")}
      subtitle={
        <span role="status" data-state={state}>
          {state === "failed"
            ? t("notifications.settings.testFailed")
            : state === "sent"
              ? t("notifications.settings.testSent")
              : t("notifications.settings.testNote")}
        </span>
      }
      wrap
      trailing={
        <Button
          variant="secondary"
          size="sm"
          busy={test.isPending}
          onClick={() => test.mutate({ device })}
        >
          {t("notifications.settings.testSend")}
        </Button>
      }
    />
  );
}

type ChoicesState = ReturnType<typeof useNotificationChoices>;

function Choices({
  overview,
  choices,
}: {
  overview: NotificationsOverview;
  choices: ChoicesState;
}) {
  const { t, i18n } = useTranslation();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  // Bots chosen for that still exist; a deleted Bot's choice stays stored but counts for nothing.
  const chosen = (bots.data ?? []).filter((bot) =>
    Object.hasOwn(overview.bots.bots, bot.id),
  ).length;
  const quiet = overview.quietHours;
  const clock = new Intl.DateTimeFormat(i18n.language, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
  const show = (minutes: number) => clock.format(Date.UTC(2000, 0, 1, 0, minutes));

  return (
    <>
      <ListGroup>
        <Row
          id="notifications-hide"
          icon={
            <Tile>
              <EyeOff />
            </Tile>
          }
          title={t("notifications.settings.hide")}
          subtitle={t("notifications.settings.hideNote")}
          wrap
          trailing={
            <Switch
              checked={overview.hideContent}
              onCheckedChange={choices.hideContent}
              label={t("notifications.settings.hide")}
            />
          }
        />
        <Row
          id="notifications-quiet"
          icon={
            <Tile>
              <Moon />
            </Tile>
          }
          title={t("notifications.settings.quiet")}
          subtitle={
            quiet
              ? t("notifications.settings.quietOn", {
                  start: show(quiet.start),
                  end: show(quiet.end),
                })
              : t("notifications.settings.quietOff")
          }
          wrap
          trailing={
            <Switch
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
        <LinkRow
          id="notifications-bots"
          to="/settings/notifications/bots"
          icon={
            <Tile>
              <BotIcon />
            </Tile>
          }
          title={t("notifications.settings.botsTitle")}
          subtitle={t("notifications.settings.botsSummary", {
            level: t(`notifications.settings.levels.${overview.bots.default}`),
          })}
          detail={
            chosen > 0 ? t("notifications.settings.botsChosen", { count: chosen }) : undefined
          }
        />
      </ListGroup>

      {overview.devices.length > 0 ? (
        <ListGroup
          title={t("notifications.settings.devices")}
          footer={t("notifications.settings.devicesNote")}
        >
          {overview.devices.map((device) => {
            const state = !device.enabled
              ? t("notifications.settings.deviceOff")
              : device.bots
                ? t("notifications.settings.deviceOwn")
                : t("notifications.settings.deviceFollows");
            return (
              <LinkRow
                key={device.id}
                id={`notifications-device-${device.id}`}
                to="/settings/notifications/devices/$device"
                params={{ device: device.id }}
                title={device.label || t("notifications.settings.unknownDevice")}
                subtitle={
                  device.current ? `${t("notifications.settings.thisDevice")} · ${state}` : state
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
  const from = useId();
  const to = useId();
  const pick = (which: "start" | "end", minutes: number) => {
    const next = which === "start" ? { start: minutes, end } : { start, end: minutes };
    if (next.start !== next.end) onChange(next.start, next.end);
  };
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 not-first:separator-t">
      <span className="flex items-center gap-2">
        <span id={from} className="text-subhead text-ink-2">
          {t("notifications.settings.from")}
        </span>
        <TimeField
          labelledBy={from}
          minutes={start}
          name="quiet-start"
          onChange={(minutes) => pick("start", minutes)}
          className="bg-fill-2"
        />
      </span>
      <span className="flex items-center gap-2">
        <span id={to} className="text-subhead text-ink-2">
          {t("notifications.settings.to")}
        </span>
        <TimeField
          labelledBy={to}
          minutes={end}
          name="quiet-end"
          onChange={(minutes) => pick("end", minutes)}
          className="bg-fill-2"
        />
      </span>
    </li>
  );
}
