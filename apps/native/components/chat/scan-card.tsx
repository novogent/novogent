import type { ScanEnd } from "@novogent/api/schemas/scan-requests";
import { phoneLabel, type ScanCardView } from "@novogent/core";
import { useScanRequest } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { ScanQrCode } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { AskDone, Rise, useAsker } from "@/components/for-you/ask-card";
import {
  CHANNEL_NAMES,
  channelIssue,
  LinkSteps,
  Live,
  OpenLink,
  useNow,
} from "@/components/messaging/parts";
import { CodeFrame } from "@/components/messaging/qr-code";
import { useBotMachines } from "@/components/roster/machines";
import { useWide } from "@/lib/device";

import { Buttons } from "./ask-card";
import { RequestEndLine, RequestFrame } from "./request-card";

/** The chat's line for how a link a person started on a Bot's scan card ended. */
export function ScanEndLine({
  end,
  by,
  dimmed,
}: {
  end: ScanEnd;
  by: string | undefined;
  dimmed: boolean;
}) {
  const { t } = useTranslation();
  const line = t(`chat.wake.scan.${end.outcome}`, {
    name: by ?? t("chat.wake.scan.someone"),
    app: CHANNEL_NAMES[end.app],
  });
  return (
    <RequestEndLine
      request="scans"
      call={end.call}
      outcome={end.outcome}
      icon={ScanQrCode}
      dimmed={dimmed}
    >
      {end.outcome === "failed" && end.app === "whatsapp" && end.failure === "elsewhere"
        ? `${line}\n${t("messaging.whatsapp.failure.elsewhere")}`
        : line}
    </RequestEndLine>
  );
}

/**
 * A Bot's request to scan a code with a phone, where it asked in its chat. The person starts the
 * link with their own sign-in, and the card reads the code live from the messaging setups, so the
 * code is on their screen only; the server follows the link and tells the Bot how it ended.
 */
export function ScanCard(props: { botId: string; topic: string | null; callId: string }) {
  return (
    <ScanRequestCard key={JSON.stringify([props.botId, props.topic, props.callId])} {...props} />
  );
}

function ScanRequestCard({ botId, topic, callId }: Parameters<typeof ScanCard>[0]) {
  const { t } = useTranslation();
  const asker = useAsker(botId, null);
  const request = useScanRequest({ botId, topic, callId }, (error, doing) =>
    t(
      channelIssue(error) ??
        (doing === "start" ? "asks.scan.failed" : "messaging.setupUnavailable"),
    ),
  );
  const target = useAsker(request.linkedId, null);
  const machine = useBotMachines().get(target.id);
  const linked = machine ? { ...target, name: machine.botName } : target;
  const now = useNow(request.ticking);
  if (request.problem)
    return (
      <LoadError
        art={<BotFace botId={linked.id || botId} size={64} state="offline" />}
        message={request.problem.message}
        onRetry={request.problem.retry}
      />
    );
  const view = request.viewAt(now);
  if (view.kind === "hidden") return null;

  if (view.kind === "done") {
    const number = phoneLabel(view.account?.phone);
    return (
      <Rise>
        <AskDone
          botId={linked.id}
          hue={linked.hue}
          title={t(`messaging.${view.app}.doneTitle`, { name: linked.name })}
          line={
            view.app === "telegram"
              ? view.username
                ? t("messaging.telegram.doneAt", { username: view.username })
                : t("messaging.telegram.doneBody")
              : view.mode === "self"
                ? t("messaging.whatsapp.doneSelf")
                : number
                  ? t("messaging.whatsapp.doneSpareAt", { number })
                  : t("messaging.whatsapp.doneSpare")
          }
        />
      </Rise>
    );
  }
  return (
    <RequestFrame
      botId={botId}
      asker={asker}
      label={t("asks.scan.title", { name: asker.name })}
      what={[t(`asks.scan.for.${view.action}`, { bot: linked.name })]}
      reason={view.reason}
    >
      <ScanBody
        key={linked.id}
        view={view}
        now={now}
        bot={linked}
        asker={asker.name}
        busy={request.busy}
        onStart={request.start}
      />
    </RequestFrame>
  );
}

/** What the card shows under its words, from starting the link to how it ended. */
function ScanBody({
  view,
  now,
  bot,
  asker,
  busy,
  onStart,
}: {
  view: Exclude<ScanCardView, { kind: "hidden" | "done" }>;
  now: number;
  /** The Bot the link is for. */
  bot: { id: string; name: string; hue: number };
  /** The name of the Bot that asked. */
  asker: string;
  busy: boolean;
  onStart: () => void;
}) {
  const { t } = useTranslation();
  // A phone cannot scan its own screen, so Telegram opens from a button there; an iPad's can be.
  const phone = !useWide();
  const [codeShown, setCodeShown] = useState(false);
  const name = bot.name;
  switch (view.kind) {
    case "ready":
      return (
        <>
          <Text size="footnote" tone="ink-2">
            {t("asks.scan.note", { name: asker })}
          </Text>
          <Buttons>
            <Button testID="scan-start" variant="primary" busy={busy} onPress={onStart}>
              {t("asks.scan.show")}
            </Button>
          </Buttons>
        </>
      );
    case "forbidden":
      return (
        <View accessible>
          <Text size="footnote" strong>
            {t("asks.scan.forbidden")}
          </Text>
          <Text size="footnote" tone="ink-2">
            {view.following ? t("asks.scan.ownerAtIt") : t("asks.scan.forbiddenLine")}
          </Text>
        </View>
      );
    case "starting":
      return (
        <View className="items-center gap-3">
          <CodeFrame
            qr={null}
            size={196}
            expired={false}
            face={<BotFace botId={bot.id} hue={bot.hue} size={44} state="working" />}
            onNewCode={onStart}
          />
          {view.installing ? (
            <Text size="footnote" tone="ink-2" className="text-center">
              {t("messaging.code.slow")}
            </Text>
          ) : null}
        </View>
      );
    case "waiting": {
      const left = view.expiresAt === null ? null : Math.max(0, view.expiresAt - now);
      const telegram = view.app === "telegram";
      const opens = telegram && phone;
      return (
        <View className="gap-3">
          <View className="items-center gap-0.5">
            <Text size="subhead" strong className="text-center">
              {opens ? t("messaging.telegram.phoneTitle") : t(`messaging.${view.app}.scanTitle`)}
            </Text>
            <Text size="footnote" tone="ink-2" className="text-center">
              {telegram
                ? t("messaging.telegram.scanBody", { name })
                : view.mode === "spare"
                  ? t("messaging.whatsapp.scanSpare", { name })
                  : t("messaging.whatsapp.scanSelf", { name })}
            </Text>
          </View>
          {!opens || codeShown ? (
            <View className="items-center">
              <CodeFrame qr={view.qr} size={196} expired={false} face={null} onNewCode={onStart} />
            </View>
          ) : null}
          <LinkSteps app={view.app} phone={phone} name={name} />
          {telegram && view.link ? (
            <OpenLink href={view.link} primary={phone}>
              {phone ? t("messaging.telegram.open") : t("messaging.telegram.openHere")}
            </OpenLink>
          ) : null}
          {!telegram && phone && view.mode === "self" ? (
            <View className="rounded-xl bg-fill-1 px-3.5 py-2.5">
              <Text size="footnote" tone="ink-2" className="text-center">
                {t("messaging.whatsapp.ownPhone")}
              </Text>
            </View>
          ) : null}
          <Live
            label={t(`messaging.${view.app}.waiting`)}
            left={telegram || (left !== null && left < 60_000) ? left : null}
          />
          {opens ? (
            <Button variant="quiet" onPress={() => setCodeShown(!codeShown)}>
              {codeShown ? t("messaging.telegram.hideCode") : t("messaging.telegram.showCode")}
            </Button>
          ) : null}
        </View>
      );
    }
    case "saving":
      return <Live label={t(`messaging.${view.app}.saving`, { name })} left={null} />;
    case "expired":
      return (
        <>
          <Text size="footnote" strong>
            {t("messaging.code.expired")}
          </Text>
          <Text size="footnote" tone="ink-2">
            {t("messaging.code.expiredBody")}
          </Text>
          <Buttons>
            <Button testID="scan-new-code" variant="primary" busy={busy} onPress={onStart}>
              {t("messaging.code.newCode")}
            </Button>
          </Buttons>
        </>
      );
    case "failed":
      return (
        <>
          <Text size="footnote" strong tone="danger" accessibilityRole="alert">
            {t(`messaging.${view.app}.failedTitle`)}
          </Text>
          <Text size="footnote" tone="ink-2">
            {t(view.failure, { name })}
          </Text>
          <Buttons>
            <Button testID="scan-again" variant="primary" busy={busy} onPress={onStart}>
              {t(`messaging.${view.app}.again`)}
            </Button>
          </Buttons>
        </>
      );
  }
}
