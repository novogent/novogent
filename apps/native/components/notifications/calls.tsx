import { CALL_WAITS, type CallSettings } from "@novogent/api/schemas/calls";
import { type BotChoices, levelOf } from "@novogent/api/schemas/notifications";
import { useCallsNote, useNotAskedBots, useNoteBots } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Select } from "@novogent/ui-native/components/select";
import { Switch } from "@novogent/ui-native/components/switch";
import {
  Bot as BotIcon,
  type LucideIcon,
  Moon,
  OctagonPause,
  Phone,
  PhoneIncoming,
  Siren,
  Timer,
} from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { go } from "@/lib/go";

import type { useNotificationChoices } from "./use-choices";

type ChoicesState = ReturnType<typeof useNotificationChoices>;
type NoteBot = NonNullable<ReturnType<typeof useNoteBots>["data"]>[number];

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
  icon: LucideIcon;
  title: string;
  note?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <Row
      leading={<Tile icon={icon} />}
      title={title}
      subtitle={note}
      trailing={<Switch testID={id} checked={checked} onCheckedChange={onChange} label={title} />}
    />
  );
}

/** A Bot with its own switch among the calls. */
function BotSwitch({
  id,
  bot,
  label,
  checked,
  disabled = false,
  onChange,
}: {
  id: string;
  bot: NoteBot;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <Row
      leading={<BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />}
      title={bot.name}
      trailing={
        <Switch
          testID={id}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onChange}
          label={label}
        />
      }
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
  const bots = useNoteBots().data ?? [];
  const notAsked = useNotAskedBots(calls);
  const note = useCallsNote(calls);
  const { setCalls, setCallBot } = choices;
  const off = bots.filter((bot) => calls.offBots.includes(bot.id)).length;
  const chosen = bots.some((bot) => calls.ownBots.includes(bot.id));

  return (
    <>
      <ListGroup title={t("notifications.settings.calls.title")} footer={note}>
        <CallSwitch
          id="calls-on"
          icon={Phone}
          title={t("notifications.settings.calls.toggle")}
          checked={calls.on}
          onChange={(on) => setCalls({ on })}
        />
        {calls.on ? (
          <CallSwitch
            id="calls-asked"
            icon={PhoneIncoming}
            title={t("notifications.settings.calls.asked")}
            note={t("notifications.settings.calls.askedNote")}
            checked={calls.asked}
            onChange={(asked) => setCalls({ asked })}
          />
        ) : null}
        {calls.on && calls.asked && notAsked.length > 0 ? (
          <Row
            testID="calls-not-asked"
            title={t("notifications.settings.calls.notAskedBots")}
            subtitle={t("notifications.settings.calls.notAskedBotsNote")}
          />
        ) : null}
        {calls.on && calls.asked
          ? notAsked.map((bot) => (
              <BotSwitch
                key={bot.id}
                id={`calls-asked-bot-${bot.id}`}
                bot={bot}
                label={t("notifications.settings.calls.notAskedBotToggle", { name: bot.name })}
                checked={!calls.notAskedBots.includes(bot.id)}
                onChange={(callsWhenAsked) => setCallBot(bot.id, { callsWhenAsked })}
              />
            ))
          : null}
        {calls.on ? (
          <CallSwitch
            id="calls-waiting"
            icon={Timer}
            title={t("notifications.settings.calls.waiting")}
            note={t("notifications.settings.calls.waitingNote")}
            checked={calls.waiting}
            onChange={(waiting) => setCalls({ waiting })}
          />
        ) : null}
        {calls.on && calls.waiting ? (
          <View className="px-4 py-3">
            <Select
              testID="calls-wait"
              label={t("notifications.settings.calls.wait")}
              value={String(calls.waitMinutes)}
              options={CALL_WAITS.map((minutes) => ({
                value: String(minutes),
                label:
                  minutes === 0
                    ? t("notifications.settings.calls.waitNow")
                    : t("notifications.settings.calls.waitMinutesName", { count: minutes }),
              }))}
              onChange={(next) => {
                const waitMinutes = CALL_WAITS.find((each) => String(each) === next);
                if (waitMinutes !== undefined) setCalls({ waitMinutes });
              }}
            />
          </View>
        ) : null}
        {calls.on ? (
          <CallSwitch
            id="calls-stopped"
            icon={OctagonPause}
            title={t("notifications.settings.calls.stopped")}
            note={t("notifications.settings.calls.stoppedNote")}
            checked={calls.stopped}
            onChange={(stopped) => setCalls({ stopped })}
          />
        ) : null}
        {calls.on ? (
          <Row
            testID="calls-bots"
            leading={<Tile icon={BotIcon} />}
            title={t("notifications.settings.calls.bots")}
            subtitle={
              off > 0
                ? t("notifications.settings.calls.botsOff", { count: off })
                : t("notifications.settings.calls.botsAll")
            }
            opens
            onPress={() => go("/settings/notifications/bots")}
          />
        ) : null}
      </ListGroup>

      {calls.on ? (
        <ListGroup>
          <CallSwitch
            id="calls-own"
            icon={Siren}
            title={t("notifications.settings.calls.own")}
            note={t("notifications.settings.calls.ownNote")}
            checked={calls.own}
            onChange={(own) => setCalls({ own })}
          />
          {calls.own ? (
            <CallSwitch
              id="calls-own-quiet"
              icon={Moon}
              title={t("notifications.settings.calls.ownQuiet")}
              note={t("notifications.settings.calls.ownQuietNote")}
              checked={calls.ownInQuietHours}
              onChange={(ownInQuietHours) => setCalls({ ownInQuietHours })}
            />
          ) : null}
          {calls.own ? (
            <Row
              title={t("notifications.settings.calls.ownBots")}
              subtitle={
                chosen
                  ? t("notifications.settings.calls.ownBotsNote")
                  : t("notifications.settings.calls.ownNone")
              }
            />
          ) : null}
          {calls.own
            ? bots.map((bot) => (
                <BotSwitch
                  key={bot.id}
                  id={`calls-own-bot-${bot.id}`}
                  bot={bot}
                  label={t("notifications.settings.calls.ownBotToggle", { name: bot.name })}
                  checked={calls.ownBots.includes(bot.id)}
                  onChange={(callsOnItsOwn) => setCallBot(bot.id, { callsOnItsOwn })}
                />
              ))
            : null}
        </ListGroup>
      ) : null}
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
  const bots = useNoteBots();
  if (!calls.on || !bots.data || bots.data.length === 0) return null;
  return (
    <ListGroup
      title={t("notifications.settings.calls.bots")}
      footer={t("notifications.settings.calls.botsNote")}
    >
      {bots.data.map((bot) => {
        const silent = levelOf(levels, bot.id) === "off";
        return (
          <BotSwitch
            key={bot.id}
            id={`calls-bot-${bot.id}`}
            bot={bot}
            label={t("notifications.settings.calls.botToggle", { name: bot.name })}
            checked={!silent && !calls.offBots.includes(bot.id)}
            disabled={silent}
            onChange={(mayCall) => choices.setCallBot(bot.id, { mayCall })}
          />
        );
      })}
    </ListGroup>
  );
}
