import type { TelegramSetup } from "@novogent/api/schemas/messaging";
import { type ChannelSetupsState, telegramBotLink } from "@novogent/core";
import { useTelegramToken } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Card } from "@novogent/ui-native/components/list";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Bot as BotIcon, Info, Lock, MessagesSquare } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { SecretField } from "@/components/connections/fields";

import {
  Heading,
  LinkSteps,
  Live,
  OpenLink,
  type ScreenBot,
  SetupHero,
  type SetupScreenProps,
  useNow,
  usePhone,
} from "./parts";
import { CodeFrame } from "./qr-code";

/** Set up, follow and finish texting a Bot from Telegram. */
export function TelegramScreen({ bot, overview, setups, connected }: SetupScreenProps) {
  const setup = setups.setups?.telegram;
  switch (setup?.phase) {
    case "waiting":
    case "expired":
      return <Waiting name={bot.name} setup={setup} setups={setups} />;
    case "saving":
    case "done":
      return <Finish bot={bot} setup={setup} setups={setups} />;
    case "failed":
      return <Failed bot={bot} setup={setup} setups={setups} />;
    default:
      return overview.channels.telegram.state === "off" ? (
        <Intro bot={bot} overview={overview} setups={setups} />
      ) : (
        connected
      );
  }
}

function Intro({ bot, overview, setups }: Omit<SetupScreenProps, "connected">) {
  const { t } = useTranslation();
  const { id: botId, name, hue } = bot;
  const asking = setups.telegramAsking;
  const points = [
    {
      icon: BotIcon,
      title: t("messaging.telegram.pointBot"),
      body: t("messaging.telegram.pointBotBody", { name }),
    },
    {
      icon: Lock,
      title: t("messaging.telegram.pointYou"),
      body: t("messaging.telegram.pointYouBody"),
    },
    {
      icon: MessagesSquare,
      title: t("messaging.telegram.pointSame", { name }),
      body: t("messaging.telegram.pointSameBody"),
    },
  ];
  return (
    <View className="gap-6 pt-2">
      <SetupHero botId={botId} hue={hue} platform="telegram" />
      <Heading title={t("messaging.telegram.introTitle", { name })}>
        {t("messaging.telegram.introBody", { name })}
      </Heading>
      <View className="gap-4 px-1">
        {points.map((point) => (
          <View key={point.title} accessible className="flex-row gap-3.5">
            <View className="size-9 items-center justify-center rounded-full bg-fill-2">
              <Icon icon={point.icon} size={20} />
            </View>
            <View className="flex-1">
              <Text size="subhead" strong>
                {point.title}
              </Text>
              <Text size="footnote" tone="ink-2">
                {point.body}
              </Text>
            </View>
          </View>
        ))}
      </View>
      {overview.canManage ? (
        <View className="gap-3">
          <Button
            testID="telegram-start"
            variant="primary"
            size="lg"
            busy={asking?.phase === "asking"}
            onPress={() => void setups.startTelegram(name)}
          >
            {asking?.phase === "asking"
              ? t("messaging.telegram.starting")
              : t("messaging.telegram.start")}
          </Button>
          {asking?.phase === "refused" ? (
            <Text
              size="footnote"
              tone="danger"
              accessibilityRole="alert"
              className="px-4 text-center"
            >
              {t(`messaging.telegram.startFailed.${asking.reason}`)}
            </Text>
          ) : (
            <Text size="footnote" tone="ink-2" className="px-4 text-center">
              {t("messaging.telegram.needsPhone")}
            </Text>
          )}
          <TokenLink botId={botId} name={name} />
        </View>
      ) : (
        <Notice icon={Info}>{t("messaging.ownerOnly")}</Notice>
      )}
    </View>
  );
}

/** "Already have a bot from BotFather?": its token, masked, goes to Hermes and nowhere else. */
function TokenLink({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const form = useTelegramToken(botId, name);
  if (!form.open)
    return (
      <View className="items-center">
        <Button testID="telegram-token-open" variant="quiet" onPress={form.show}>
          {t("messaging.telegram.tokenOpen")}
        </Button>
      </View>
    );
  return (
    <Card className="gap-4 p-4">
      <SecretField
        id="telegram-token"
        autoFocus
        label={t("messaging.telegram.tokenLabel")}
        hint={t("messaging.telegram.tokenHint")}
        error={form.problem}
        value={form.token}
        onChange={form.setToken}
        onSubmitEditing={form.save}
      />
      <View className="flex-row flex-wrap gap-2">
        <Button
          testID="telegram-token-save"
          variant="primary"
          disabled={form.token.trim() === ""}
          busy={form.saving}
          onPress={form.save}
        >
          {form.saving ? t("messaging.telegram.tokenSaving") : t("messaging.telegram.tokenSave")}
        </Button>
        <Button variant="quiet" onPress={form.close}>
          {t("messaging.cancel")}
        </Button>
      </View>
    </Card>
  );
}

function Waiting({
  name,
  setup,
  setups,
}: {
  name: string;
  setup: TelegramSetup;
  setups: ChannelSetupsState;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const [showCode, setShowCode] = useState(false);
  const now = useNow(setup.phase === "waiting");
  const left = Math.max(0, setup.expiresAt - now);
  const expired = setup.phase === "expired" || left <= 0;
  const codeShown = !phone || showCode;
  const again = () => void setups.startTelegram(name);

  return (
    <View className="gap-6 pt-2">
      <Heading
        title={
          expired
            ? t("messaging.code.expired")
            : phone
              ? t("messaging.telegram.phoneTitle")
              : t("messaging.telegram.scanTitle")
        }
      >
        {expired ? t("messaging.code.expiredBody") : t("messaging.telegram.scanBody", { name })}
      </Heading>
      {codeShown ? (
        <CodeFrame qr={setup.qr} size={232} expired={expired} face={null} onNewCode={again} share />
      ) : null}
      {expired ? (
        codeShown ? null : (
          <Button testID="new-code" variant="primary" size="lg" onPress={again}>
            {t("messaging.code.newCode")}
          </Button>
        )
      ) : (
        <>
          <LinkSteps app="telegram" phone={phone} name={name} />
          <OpenLink href={setup.link} primary={phone}>
            {phone ? t("messaging.telegram.open") : t("messaging.telegram.openHere")}
          </OpenLink>
          <Live label={t("messaging.telegram.waiting")} left={left} />
        </>
      )}
      <View className="flex-row flex-wrap items-center justify-center gap-1">
        {phone && !expired ? (
          <Button testID="telegram-code" variant="quiet" onPress={() => setShowCode(!showCode)}>
            {showCode ? t("messaging.telegram.hideCode") : t("messaging.telegram.showCode")}
          </Button>
        ) : null}
        <Button testID="setup-cancel" variant="quiet" onPress={setups.cancelTelegram}>
          {t("messaging.cancel")}
        </Button>
      </View>
    </View>
  );
}

/** Saving, then done, as one moment: the working face stays, then the way to say hi comes in. */
function Finish({
  bot,
  setup,
  setups,
}: {
  bot: ScreenBot;
  setup: TelegramSetup;
  setups: ChannelSetupsState;
}) {
  const { t } = useTranslation();
  const { id: botId, name, hue } = bot;
  const done = setup.phase === "done";
  return (
    <View className="gap-6 pt-6">
      <SetupHero
        botId={botId}
        hue={hue}
        platform="telegram"
        state={done ? "done" : "working"}
        size={96}
      />
      <View accessibilityLiveRegion="polite">
        <Heading
          title={
            done
              ? t("messaging.telegram.doneTitle", { name })
              : t("messaging.telegram.saving", { name })
          }
        >
          {done
            ? setup.username
              ? t("messaging.telegram.doneAt", { username: setup.username })
              : t("messaging.telegram.doneBody")
            : t("messaging.telegram.savingBody")}
        </Heading>
      </View>
      {done ? (
        <View className="gap-2">
          {setup.username ? (
            <OpenLink href={telegramBotLink(setup.username)}>
              {t("messaging.telegram.openBot")}
            </OpenLink>
          ) : null}
          <Button testID="setup-done" size="lg" onPress={setups.cancelTelegram}>
            {t("messaging.done")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

function Failed({
  bot,
  setup,
  setups,
}: {
  bot: ScreenBot;
  setup: TelegramSetup;
  setups: ChannelSetupsState;
}) {
  const { t } = useTranslation();
  const { id: botId, name, hue } = bot;
  return (
    <View className="gap-6 pt-4">
      <SetupHero botId={botId} hue={hue} platform="telegram" state="error" />
      <View accessibilityRole="alert">
        <Heading title={t("messaging.telegram.failedTitle")}>
          {setup.failure ? t(`messaging.telegram.failure.${setup.failure}`) : null}
        </Heading>
      </View>
      <View className="gap-2">
        <Button
          testID="setup-again"
          variant="primary"
          size="lg"
          onPress={() => void setups.startTelegram(name)}
        >
          {t("messaging.telegram.again")}
        </Button>
        <Button size="lg" onPress={setups.cancelTelegram}>
          {t("messaging.goBack")}
        </Button>
      </View>
    </View>
  );
}
