import { CALL_WAITS, type CallSettings } from "@novogent/api/schemas/calls";
import { levelOf, type BotChoices } from "@novogent/api/schemas/notifications";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Segmented } from "@novogent/ui/components/segmented";
import { Switch } from "@novogent/ui/components/switch";
import { useQuery } from "@tanstack/react-query";
import {
  Bot as BotIcon,
  Moon,
  OctagonPause,
  Phone,
  PhoneIncoming,
  Siren,
  Timer,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { LinkRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { orpc } from "@/utils/orpc";

import type { useNotificationChoices } from "./use-choices";

type ChoicesState = ReturnType<typeof useNotificationChoices>;

/** One switch of the calls, with its words and its icon. */
function CallSwitch({
  id,
  icon,
  title,
  note,
  checked,
  onChange,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  note: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <Row
      id={id}
      icon={<Tile>{icon}</Tile>}
      title={title}
      subtitle={note}
      wrap
      trailing={<Switch checked={checked} onCheckedChange={onChange} label={title} />}
    />
  );
}

/**
 * Whether Bots may call the person inside the app, and what for: the calls they asked for, a Bot
 * that waits for them, something that stopped, and, apart from those, what a chosen Bot finds
 * important by itself. The Bots are chosen on the Bots page.
 */
export function CallChoicesList({
  calls,
  choices,
}: {
  calls: CallSettings;
  choices: ChoicesState;
}) {
  const { t } = useTranslation();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const { setCalls } = choices;
  const off = (bots.data ?? []).filter((bot) => calls.offBots.includes(bot.id)).length;
  const wait = (minutes: number) =>
    minutes === 0
      ? t("notifications.settings.calls.waitNow")
      : t("notifications.settings.calls.waitMinutesName", { count: minutes });

  return (
    <>
      <ListGroup
        title={t("notifications.settings.calls.title")}
        footer={
          !calls.on
            ? t("notifications.settings.calls.off")
            : calls.own && calls.ownInQuietHours
              ? t("notifications.settings.calls.onOwnQuiet")
              : t("notifications.settings.calls.on")
        }
      >
        <Row
          id="calls-on"
          icon={
            <Tile>
              <Phone />
            </Tile>
          }
          title={t("notifications.settings.calls.toggle")}
          wrap
          trailing={
            <Switch
              checked={calls.on}
              onCheckedChange={(on) => setCalls({ on })}
              label={t("notifications.settings.calls.toggle")}
            />
          }
        />
        {calls.on ? (
          <>
            <CallSwitch
              id="calls-asked"
              icon={<PhoneIncoming />}
              title={t("notifications.settings.calls.asked")}
              note={t("notifications.settings.calls.askedNote")}
              checked={calls.asked}
              onChange={(asked) => setCalls({ asked })}
            />
            {calls.asked ? <NotAskedBots calls={calls} choices={choices} /> : null}
            <CallSwitch
              id="calls-waiting"
              icon={<Timer />}
              title={t("notifications.settings.calls.waiting")}
              note={t("notifications.settings.calls.waitingNote")}
              checked={calls.waiting}
              onChange={(waiting) => setCalls({ waiting })}
            />
            {calls.waiting ? (
              <li id="calls-wait" className="space-y-2 px-4 py-3 not-first:separator-t">
                <p className="text-footnote text-ink-2">{t("notifications.settings.calls.wait")}</p>
                <Segmented
                  legend={t("notifications.settings.calls.wait")}
                  value={String(calls.waitMinutes)}
                  options={CALL_WAITS.map((minutes) => ({
                    value: String(minutes),
                    label:
                      minutes === 0
                        ? wait(0)
                        : t("notifications.settings.calls.waitMinutes", { count: minutes }),
                    name: wait(minutes),
                  }))}
                  onChange={(next) => {
                    const waitMinutes = CALL_WAITS.find((each) => String(each) === next);
                    if (waitMinutes !== undefined) setCalls({ waitMinutes });
                  }}
                />
              </li>
            ) : null}
            <CallSwitch
              id="calls-stopped"
              icon={<OctagonPause />}
              title={t("notifications.settings.calls.stopped")}
              note={t("notifications.settings.calls.stoppedNote")}
              checked={calls.stopped}
              onChange={(stopped) => setCalls({ stopped })}
            />
            <LinkRow
              id="calls-bots"
              to="/settings/notifications/bots"
              icon={
                <Tile>
                  <BotIcon />
                </Tile>
              }
              title={t("notifications.settings.calls.bots")}
              subtitle={
                off > 0
                  ? t("notifications.settings.calls.botsOff", { count: off })
                  : t("notifications.settings.calls.botsAll")
              }
            />
          </>
        ) : null}
      </ListGroup>

      {calls.on ? (
        <ListGroup>
          <CallSwitch
            id="calls-own"
            icon={<Siren />}
            title={t("notifications.settings.calls.own")}
            note={t("notifications.settings.calls.ownNote")}
            checked={calls.own}
            onChange={(own) => setCalls({ own })}
          />
          {calls.own ? (
            <>
              <CallSwitch
                id="calls-own-quiet"
                icon={<Moon />}
                title={t("notifications.settings.calls.ownQuiet")}
                note={t("notifications.settings.calls.ownQuietNote")}
                checked={calls.ownInQuietHours}
                onChange={(ownInQuietHours) => setCalls({ ownInQuietHours })}
              />
              <OwnBots calls={calls} choices={choices} />
            </>
          ) : null}
        </ListGroup>
      ) : null}
    </>
  );
}

/**
 * The Bots whose word that the person asked for a call no longer counts, each with the way back. One
 * switched on again stays in the list while the page is open, so its switch does not vanish.
 */
function NotAskedBots({ calls, choices }: { calls: CallSettings; choices: ChoicesState }) {
  const { t } = useTranslation();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const [seen, setSeen] = useState(calls.notAskedBots);
  const added = calls.notAskedBots.filter((id) => !seen.includes(id));
  if (added.length > 0) setSeen([...seen, ...added]);
  const listed = (bots.data ?? []).filter((bot) => seen.includes(bot.id));
  if (listed.length === 0) return null;
  return (
    <>
      <li id="calls-not-asked" className="px-4 py-3 not-first:separator-t">
        <p className="text-subhead">{t("notifications.settings.calls.notAskedBots")}</p>
        <p className="text-footnote text-pretty text-ink-2">
          {t("notifications.settings.calls.notAskedBotsNote")}
        </p>
      </li>
      {listed.map((bot) => (
        <Row
          key={bot.id}
          id={`calls-asked-bot-${bot.id}`}
          icon={<BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />}
          title={bot.name}
          trailing={
            <Switch
              checked={!calls.notAskedBots.includes(bot.id)}
              onCheckedChange={(callsWhenAsked) => choices.setCallBot(bot.id, { callsWhenAsked })}
              label={t("notifications.settings.calls.notAskedBotToggle", { name: bot.name })}
            />
          }
        />
      ))}
    </>
  );
}

/** The Bots the person lets call on their own judgment; none until they choose one. */
function OwnBots({ calls, choices }: { calls: CallSettings; choices: ChoicesState }) {
  const { t } = useTranslation();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const chosen = (bots.data ?? []).some((bot) => calls.ownBots.includes(bot.id));
  return (
    <>
      <li className="px-4 py-3 not-first:separator-t">
        <p className="text-subhead">{t("notifications.settings.calls.ownBots")}</p>
        <p className="text-footnote text-pretty text-ink-2">
          {chosen
            ? t("notifications.settings.calls.ownBotsNote")
            : t("notifications.settings.calls.ownNone")}
        </p>
      </li>
      {(bots.data ?? []).map((bot) => (
        <Row
          key={bot.id}
          id={`calls-own-bot-${bot.id}`}
          icon={<BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />}
          title={bot.name}
          trailing={
            <Switch
              checked={calls.ownBots.includes(bot.id)}
              onCheckedChange={(callsOnItsOwn) => choices.setCallBot(bot.id, { callsOnItsOwn })}
              label={t("notifications.settings.calls.ownBotToggle", { name: bot.name })}
            />
          }
        />
      ))}
    </>
  );
}

/** Which Bots may call at all, on the Bots page, once the person lets Bots call. */
export function CallBotsList({
  calls,
  levels,
  choices,
}: {
  calls: CallSettings;
  levels: BotChoices;
  choices: ChoicesState;
}) {
  const { t } = useTranslation();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  if (!calls.on || !bots.data || bots.data.length === 0) return null;
  return (
    <ListGroup
      title={t("notifications.settings.calls.bots")}
      footer={t("notifications.settings.calls.botsNote")}
    >
      {bots.data.map((bot) => {
        const silent = levelOf(levels, bot.id) === "off";
        return (
          <Row
            key={bot.id}
            id={`calls-bot-${bot.id}`}
            icon={<BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />}
            title={bot.name}
            trailing={
              <Switch
                checked={!silent && !calls.offBots.includes(bot.id)}
                disabled={silent}
                onCheckedChange={(mayCall) => choices.setCallBot(bot.id, { mayCall })}
                label={t("notifications.settings.calls.botToggle", { name: bot.name })}
              />
            }
          />
        );
      })}
    </ListGroup>
  );
}
