import type { WhatsAppLink, WhatsAppMode } from "@novogent/api/schemas/messaging";
import {
  accountLabel,
  type ChannelSetupsState,
  phoneLabel,
  whatsAppChatLink,
} from "@novogent/core";
import { useSlowCode } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card } from "@novogent/ui-native/components/list";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Info } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { ChoiceList } from "@/components/choice-list";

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

/** Link, follow and finish texting a Bot on WhatsApp. */
export function WhatsAppScreen({ bot, overview, setups, connected }: SetupScreenProps) {
  const link = setups.setups?.whatsapp;
  if (!link) {
    if (overview.channels.whatsapp.state !== "off") return connected;
    return <Intro bot={bot} overview={overview} setups={setups} />;
  }
  if (link.phase === "failed") return <Failed bot={bot} link={link} setups={setups} />;
  const finishing = link.phase === "saving" || link.phase === "done";
  return finishing ? (
    <Finish bot={bot} link={link} setups={setups} />
  ) : (
    <Linking bot={bot} link={link} setups={setups} />
  );
}

/** Starts a link and says so until the server has answered. */
function useStart(setups: ChannelSetupsState) {
  const [busy, setBusy] = useState(false);
  return {
    busy,
    start: (mode: WhatsAppMode) => {
      setBusy(true);
      void setups.startWhatsApp(mode).finally(() => setBusy(false));
    },
  };
}

function Intro({ bot, overview, setups }: Omit<SetupScreenProps, "connected">) {
  const { t } = useTranslation();
  const { id: botId, name, hue } = bot;
  const [mode, setMode] = useState<WhatsAppMode>("self");
  const { busy, start } = useStart(setups);
  return (
    <View className="gap-6 pt-2">
      <SetupHero botId={botId} hue={hue} platform="whatsapp" />
      <Heading title={t("messaging.whatsapp.introTitle", { name })}>
        {t("messaging.whatsapp.introBody")}
      </Heading>
      {overview.canManage ? (
        <>
          <ChoiceList
            legend={t("messaging.whatsapp.which")}
            value={mode}
            onChange={setMode}
            options={[
              {
                value: "self",
                label: t("messaging.whatsapp.self"),
                hint: t("messaging.whatsapp.selfBody", { name }),
              },
              {
                value: "spare",
                label: t("messaging.whatsapp.spare"),
                hint: t("messaging.whatsapp.spareBody", { name }),
              },
            ]}
          />
          <View className="gap-3">
            <Button
              testID="whatsapp-start"
              variant="primary"
              size="lg"
              busy={busy}
              onPress={() => start(mode)}
            >
              {t("messaging.whatsapp.start")}
            </Button>
            <Text size="footnote" tone="ink-2" className="px-4 text-center">
              {t("messaging.whatsapp.risk")}
            </Text>
          </View>
        </>
      ) : (
        <Notice icon={Info}>{t("messaging.ownerOnly")}</Notice>
      )}
    </View>
  );
}

function Linking({
  bot,
  link,
  setups,
}: {
  bot: ScreenBot;
  link: WhatsAppLink;
  setups: ChannelSetupsState;
}) {
  const { t } = useTranslation();
  const { id: botId, name, hue } = bot;
  const phone = usePhone();
  const now = useNow(link.phase === "waiting");
  const left = link.expiresAt === null ? null : Math.max(0, link.expiresAt - now);
  const expired = link.phase === "expired" || left === 0;
  const ready = link.phase === "waiting" && link.qr !== null;
  // The first link downloads WhatsApp's bridge, which takes a minute: say so only once it is slow.
  const slow = useSlowCode(!ready && !expired);
  return (
    <View className="gap-6 pt-2">
      <Heading title={expired ? t("messaging.code.expired") : t("messaging.whatsapp.scanTitle")}>
        {expired
          ? t("messaging.code.expiredBody")
          : link.mode === "spare"
            ? t("messaging.whatsapp.scanSpare", { name })
            : t("messaging.whatsapp.scanSelf", { name })}
      </Heading>
      <CodeFrame
        qr={ready ? link.qr : null}
        size={256}
        expired={expired}
        face={<BotFace botId={botId} hue={hue} size={52} state={expired ? "idle" : "working"} />}
        onNewCode={() => void setups.startWhatsApp(link.mode)}
        share
      />
      {slow ? (
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="text-center">
          {t("messaging.code.slow")}
        </Text>
      ) : null}
      {expired ? null : <LinkSteps app="whatsapp" />}
      {phone && link.mode === "self" && !expired ? (
        <Card className="px-4 py-3">
          <Text size="footnote" tone="ink-2" className="text-center">
            {t("messaging.whatsapp.ownPhone")}
          </Text>
        </Card>
      ) : null}
      {ready && !expired ? (
        <Live
          label={t("messaging.whatsapp.waiting")}
          left={left !== null && left < 60_000 ? left : null}
        />
      ) : null}
      <View className="items-center">
        <Button testID="setup-cancel" variant="quiet" onPress={setups.cancelWhatsApp}>
          {t("messaging.cancel")}
        </Button>
      </View>
    </View>
  );
}

function Finish({
  bot,
  link,
  setups,
}: {
  bot: ScreenBot;
  link: WhatsAppLink;
  setups: ChannelSetupsState;
}) {
  const { t } = useTranslation();
  const { id: botId, name, hue } = bot;
  const done = link.phase === "done";
  const number = phoneLabel(link.account?.phone);
  const account = accountLabel(link.account);
  return (
    <View className="gap-6 pt-6">
      <SetupHero
        botId={botId}
        hue={hue}
        platform="whatsapp"
        state={done ? "done" : "working"}
        size={96}
      />
      <View accessibilityLiveRegion="polite">
        <Heading
          title={
            done
              ? t("messaging.whatsapp.doneTitle", { name })
              : t("messaging.whatsapp.saving", { name })
          }
        >
          {done
            ? link.mode === "spare"
              ? number
                ? t("messaging.whatsapp.doneSpareAt", { number })
                : t("messaging.whatsapp.doneSpare")
              : t("messaging.whatsapp.doneSelf")
            : account
              ? t("messaging.whatsapp.savingAs", { account })
              : t("messaging.whatsapp.savingBody")}
        </Heading>
      </View>
      {done ? (
        <View className="gap-2">
          {link.account?.phone ? (
            <OpenLink href={whatsAppChatLink(link.account.phone)}>
              {t("messaging.whatsapp.openChat")}
            </OpenLink>
          ) : null}
          <Button testID="setup-done" size="lg" onPress={setups.cancelWhatsApp}>
            {t("messaging.done")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

function Failed({
  bot,
  link,
  setups,
}: {
  bot: ScreenBot;
  link: WhatsAppLink;
  setups: ChannelSetupsState;
}) {
  const { t } = useTranslation();
  const { id: botId, name, hue } = bot;
  const { busy, start } = useStart(setups);
  return (
    <View className="gap-6 pt-4">
      <SetupHero botId={botId} hue={hue} platform="whatsapp" state="error" />
      <View accessibilityRole="alert">
        <Heading title={t("messaging.whatsapp.failedTitle")}>
          {t(`messaging.whatsapp.failure.${link.failure ?? "unknown"}`, { name })}
        </Heading>
      </View>
      <View className="gap-2">
        <Button
          testID="setup-again"
          variant="primary"
          size="lg"
          busy={busy}
          onPress={() => start(link.mode)}
        >
          {t("messaging.whatsapp.again")}
        </Button>
        <Button size="lg" onPress={setups.cancelWhatsApp}>
          {t("messaging.goBack")}
        </Button>
      </View>
    </View>
  );
}
