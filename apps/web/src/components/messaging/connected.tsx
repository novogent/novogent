import type { AllowedPerson, ChannelId, MessagingOverview } from "@novogent/api/schemas/messaging";
import { telegramBotLink, whatsAppChatLink, type AccessRequestsState } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import { ChannelOwner } from "./channel-owner";
import { ChannelRules } from "./channel-rules";
import { InlineConfirm } from "./confirm";
import { CHANNEL_NAMES, CheckChannel, OpenLink, SetupHero, StatusPill } from "./parts";
import { People } from "./people";

/** A channel that is set up: how it stands, a check, who may write, and turning it off. */
export function Connected({
  botId,
  name,
  hue,
  channelId,
  overview,
  access,
  allowed,
  onTurnedOff,
}: {
  botId: string;
  name: string;
  hue: number;
  channelId: ChannelId;
  overview: MessagingOverview;
  access: AccessRequestsState;
  allowed: AllowedPerson[];
  onTurnedOff: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const channel = overview.channels[channelId];
  const channelName = CHANNEL_NAMES[channelId];
  const ownNumber = channelId === "whatsapp" && channel.mode === "self";
  const open =
    channelId === "telegram"
      ? channel.username
        ? { href: telegramBotLink(channel.username), label: t("messaging.telegram.openBot") }
        : null
      : channel.account?.phone
        ? { href: whatsAppChatLink(channel.account.phone), label: t("messaging.whatsapp.openChat") }
        : null;
  const note =
    channelId === "telegram"
      ? t("messaging.telegram.note", { name })
      : channel.mode === "self"
        ? t("messaging.whatsapp.noteSelf", { name })
        : t("messaging.whatsapp.noteSpare", { name });

  return (
    <div className="flex flex-col items-center pt-4 text-center">
      <SetupHero
        botId={botId}
        hue={hue}
        platform={channelId}
        state={channel.state === "problem" ? "offline" : "idle"}
      />
      <h2 className="mt-5 text-title">
        {t("messaging.onChannel", { name, channel: channelName })}
      </h2>
      <StatusPill channel={channel} />
      {channel.shared ? (
        <Notice className="mt-6">{t("messaging.shared", { channel: channelName })}</Notice>
      ) : null}
      <div className="mt-8 w-full">
        {open ? <OpenLink href={open.href}>{open.label}</OpenLink> : null}
        <p className="mt-3 px-4 text-footnote text-balance text-ink-2 first:mt-0">{note}</p>
      </div>
      <CheckChannel botId={botId} channel={channelId} name={name} />
      {overview.canManage && !channel.shared ? (
        <ChannelRules
          botId={botId}
          name={name}
          platform={channelId}
          rules={overview.rules[channelId]}
        />
      ) : null}
      {overview.canManage && !ownNumber ? (
        <People botId={botId} name={name} platform={channelId} access={access} allowed={allowed} />
      ) : null}
      {overview.canManage && !channel.shared ? (
        <ChannelOwner
          botId={botId}
          name={name}
          platform={channelId}
          platformName={channelName}
          overview={overview}
          ownNumber={ownNumber}
        />
      ) : null}
      {overview.canManage && !channel.shared ? (
        <div className="mt-10 w-full">
          <InlineConfirm
            trigger={(openConfirm, ref) => (
              <button
                ref={ref}
                type="button"
                data-turn-off
                onClick={openConfirm}
                className={buttonVariants({ variant: "quietDanger" })}
              >
                {t("messaging.turnOff.action", { channel: channelName })}
              </button>
            )}
            title={t("messaging.turnOff.title", { channel: channelName })}
            body={
              <>
                <p>{t(`messaging.turnOff.${channelId}`, { name })}</p>
                <p className="mt-2 text-footnote">{t("messaging.turnOff.restartNote")}</p>
              </>
            }
            confirm={t("messaging.turnOff.confirm")}
            working={t("messaging.turnOff.working")}
            failed={t("messaging.turnOff.failed", { channel: channelName })}
            onConfirm={async () => {
              await client.messaging.turnOff({ botId, channel: channelId });
              toast(t("messaging.turnOff.done", { name, channel: channelName }));
              await queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
              onTurnedOff();
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
