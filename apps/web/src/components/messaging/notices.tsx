import type { MessagingOverview } from "@novogent/api/schemas/messaging";
import { useMessagingGateway } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { Power, RotateCw } from "lucide-react";
import type { ReactNode } from "react";

import { Notice } from "@/components/states";

import { InlineConfirm } from "./confirm";

/**
 * Hermes's messaging is off, so nothing answers on Telegram or WhatsApp. The superadmin can turn
 * it on (one question first, since it starts a process for every Bot); anyone else is told who can.
 */
export function GatewayNotice({
  botId,
  name,
  overview,
}: {
  botId: string;
  name: string;
  overview: MessagingOverview;
}) {
  const { t } = useTranslation();
  const { start } = useMessagingGateway(botId);
  if (overview.gateway === "running") return null;
  return (
    <TitledNotice
      icon={<Power strokeWidth={2.5} aria-hidden />}
      title={t("messaging.gateway.title", { name })}
    >
      <p>
        {overview.canManage
          ? t("messaging.gateway.body")
          : `${t("messaging.gateway.body")} ${t("messaging.gateway.askOwner")}`}
      </p>
      {overview.canManage ? (
        <div className="mt-3">
          <InlineConfirm
            tone="bot"
            trigger={(open, ref) => (
              <button
                ref={ref}
                type="button"
                data-gateway-start
                onClick={open}
                className={buttonVariants()}
              >
                {t("messaging.gateway.turnOn")}
              </button>
            )}
            title={t("messaging.gateway.confirmTitle")}
            body={t("messaging.gateway.confirmBody")}
            confirm={t("messaging.gateway.turnOn")}
            working={t("messaging.gateway.working")}
            failed={t("messaging.gateway.failed")}
            onConfirm={start}
          />
        </div>
      ) : null}
    </TitledNotice>
  );
}

/** A channel was saved, but the running messaging has not picked it up; a restart finishes it. */
export function RestartNotice({ botId, overview }: { botId: string; overview: MessagingOverview }) {
  const { t } = useTranslation();
  const { reread } = useMessagingGateway(botId);
  if (!overview.restartNeeded || !overview.canManage) return null;
  return (
    <TitledNotice
      icon={<RotateCw strokeWidth={2.5} aria-hidden />}
      title={t("messaging.restart.title")}
    >
      <p>{t("messaging.restart.body")}</p>
      <div className="mt-3">
        <RestartMessaging botId={botId} onRestarted={reread} />
      </div>
    </TitledNotice>
  );
}

/**
 * Restarts Hermes's messaging after one confirmation, which says that Bots in the middle of
 * something on Telegram or WhatsApp stop. The superadmin only, as the procedure is.
 */
export function RestartMessaging({
  botId,
  onRestarted,
}: {
  botId: string;
  onRestarted: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { restart } = useMessagingGateway(botId);
  return (
    <InlineConfirm
      trigger={(open, ref) => (
        <button ref={ref} type="button" data-restart onClick={open} className={buttonVariants()}>
          {t("messaging.restart.action")}
        </button>
      )}
      title={t("messaging.restart.confirmTitle")}
      body={t("messaging.restart.confirmBody")}
      confirm={t("messaging.restart.action")}
      working={t("messaging.restart.working")}
      failed={t("messaging.restart.failed")}
      onConfirm={async () => {
        await restart();
        await onRestarted();
      }}
    />
  );
}

function TitledNotice({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <Notice tone="warning" icon={icon} role="status" className="animate-fade text-start">
      <p className="font-semibold">{title}</p>
      <div className="text-footnote text-ink-2">{children}</div>
    </Notice>
  );
}
