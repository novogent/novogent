import type { ScanEnd, ScanStart } from "@novogent/api/schemas/scan-requests";
import {
  phoneLabel,
  scanCardView,
  telegramActive,
  whatsAppActive,
  type ScanCardView,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ScanQrCode } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { AskDone, useAsker } from "@/components/for-you/ask-card";
import {
  CHANNEL_NAMES,
  channelIssue,
  LinkSteps,
  Live,
  OpenLink,
  usePhone,
  useNow,
} from "@/components/messaging/parts";
import { CodeFrame } from "@/components/messaging/qr-code";
import { useBotMachines } from "@/components/roster/machines";
import { LoadError } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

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
  return (
    <RequestEndLine
      request="scans"
      call={end.call}
      outcome={end.outcome}
      icon={ScanQrCode}
      dimmed={dimmed}
    >
      {t(`chat.wake.scan.${end.outcome}`, {
        name: by ?? t("chat.wake.scan.someone"),
        app: CHANNEL_NAMES[end.app],
      })}
      {end.outcome === "failed" && end.app === "whatsapp" && end.failure === "elsewhere" ? (
        <span className="block">{t("messaging.whatsapp.failure.elsewhere")}</span>
      ) : null}
    </RequestEndLine>
  );
}

/** How often and how long a card looks for a request Hermes has not stored yet. */
const LOOK_EVERY_MS = 2000;
const LOOKS = 15;
/** How often a running link is read, as the messaging pages read it. */
const FOLLOW_EVERY_MS = 1500;

type Shown = Exclude<ScanCardView, { kind: "hidden" }>;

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
  const queryClient = useQueryClient();
  const asker = useAsker(botId, null);
  const input = { botId, topic, callId };
  const requestKey = orpc.scans.request.queryKey({ input });
  const request = useQuery({
    ...orpc.scans.request.queryOptions({ input }),
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.state === "missing")
        return query.state.dataUpdateCount < LOOKS ? LOOK_EVERY_MS : false;
      return data?.state === "open" && data.following ? LOOK_EVERY_MS : false;
    },
    meta: { ownErrorState: true },
  });
  const open = request.data?.state === "open" ? request.data : null;
  const target = useAsker(open?.botId ?? null, null);
  const machine = useBotMachines().get(target.id);
  const linked = machine ? { ...target, name: machine.botName } : target;
  const setupsInput = { botId: open?.botId ?? botId, watching: true };
  // An owner's screen reads the code as the messaging pages do; reading it keeps a WhatsApp code
  // alive. A link that ended needs no reading until the person starts another.
  const reading = open !== null && open.allowed && (open.following || open.ended === null);
  const setups = useQuery({
    ...orpc.messaging.setups.queryOptions({ input: setupsInput }),
    enabled: reading,
    refetchInterval: (query) =>
      open?.following ||
      whatsAppActive(query.state.data?.whatsapp) ||
      telegramActive(query.state.data?.telegram)
        ? FOLLOW_EVERY_MS
        : false,
    meta: { ownErrorState: true },
  });
  const [started, setStarted] = useState<ScanStart["outcome"] | null>(null);
  const start = useMutation({
    mutationFn: (revision: string) => client.scans.start({ ...input, revision }),
    retry: false,
    onSuccess: (result) => setStarted(result.outcome),
    onError: (error) => {
      toast.error(t(channelIssue(error) ?? "asks.scan.failed"));
    },
    onSettled: async () => {
      // Even if the reply was lost, a new link may have replaced the old code.
      queryClient.removeQueries({
        queryKey: orpc.messaging.setups.queryKey({ input: setupsInput }),
      });
      await queryClient.refetchQueries({ queryKey: requestKey });
    },
  });
  const ticking =
    open?.following === true ||
    whatsAppActive(setups.data?.whatsapp) ||
    telegramActive(setups.data?.telegram);
  const now = useNow(ticking);
  if (request.isError || (reading && setups.isError)) {
    const unread = request.isError ? request : setups;
    return (
      <LoadError
        botId={linked.id || botId}
        message={t(channelIssue(unread.error) ?? "messaging.setupUnavailable")}
        onRetry={() => void unread.refetch()}
      />
    );
  }
  const view = scanCardView(request.data, setups.data, started, now);
  if (view.kind === "hidden") return null;

  if (view.kind === "done") {
    const number = phoneLabel(view.account?.phone);
    return (
      <div data-scan="done" data-scan-for={view.action} className="max-w-full">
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
          className="animate-rise"
        />
      </div>
    );
  }

  const label = t("asks.scan.title", { name: asker.name });
  return (
    <div data-scan={view.kind} data-scan-for={view.action} className="max-w-full">
      <RequestFrame
        botId={botId}
        asker={asker}
        label={label}
        what={
          <span className="block text-ink">
            {t(`asks.scan.for.${view.action}`, { bot: linked.name })}
          </span>
        }
        reason={view.reason}
      >
        <ScanBody
          key={linked.id}
          view={view}
          now={now}
          bot={linked}
          asker={asker.name}
          busy={start.isPending}
          onStart={() => open && start.mutate(open.revision)}
        />
      </RequestFrame>
    </div>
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
  view: Exclude<Shown, { kind: "done" }>;
  now: number;
  /** The Bot the link is for. */
  bot: { id: string; name: string; hue: number };
  /** The name of the Bot that asked. */
  asker: string;
  busy: boolean;
  onStart: () => void;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const [codeShown, setCodeShown] = useState(false);
  const name = bot.name;
  switch (view.kind) {
    case "ready":
      return (
        <>
          <p className="text-footnote text-pretty text-ink-2">
            {t("asks.scan.note", { name: asker })}
          </p>
          <Buttons>
            <Button variant="primary" busy={busy} onClick={onStart} data-scan-start>
              {t("asks.scan.show")}
            </Button>
          </Buttons>
        </>
      );
    case "forbidden":
      return (
        <p role="status" className="text-footnote text-pretty text-ink-2">
          <span className="block font-medium text-ink">{t("asks.scan.forbidden")}</span>
          {view.following ? t("asks.scan.ownerAtIt") : t("asks.scan.forbiddenLine")}
        </p>
      );
    case "starting":
      return (
        <div className="text-center">
          <CodeFrame
            qr={null}
            size={phone ? 196 : 212}
            expired={false}
            face={<BotFace botId={bot.id} hue={bot.hue} size={44} state="working" />}
            onNewCode={onStart}
          />
          {view.installing ? (
            <p className="mt-3 animate-fade text-footnote text-ink-2">{t("messaging.code.slow")}</p>
          ) : null}
        </div>
      );
    case "waiting": {
      const left = view.expiresAt === null ? null : Math.max(0, view.expiresAt - now);
      const telegram = view.app === "telegram";
      // A phone cannot scan its own screen: Telegram opens from a button there instead.
      const shown = !(telegram && phone) || codeShown;
      return (
        <div className="text-center">
          <p className="text-subhead font-medium text-balance">
            {telegram && phone
              ? t("messaging.telegram.phoneTitle")
              : t(`messaging.${view.app}.scanTitle`)}
          </p>
          <p className="mx-auto mt-0.5 max-w-80 text-footnote text-balance text-ink-2">
            {telegram
              ? t("messaging.telegram.scanBody", { name })
              : view.mode === "spare"
                ? t("messaging.whatsapp.scanSpare", { name })
                : t("messaging.whatsapp.scanSelf", { name })}
          </p>
          {shown ? (
            <CodeFrame
              qr={view.qr}
              size={phone ? 196 : 212}
              expired={false}
              face={null}
              onNewCode={onStart}
              className="mt-4"
            />
          ) : null}
          <div className="text-start">
            <LinkSteps app={view.app} phone={phone} name={name} />
          </div>
          {telegram && view.link ? (
            <div className="mt-5">
              <OpenLink href={view.link} primary={phone}>
                {phone ? t("messaging.telegram.open") : t("messaging.telegram.openHere")}
              </OpenLink>
            </div>
          ) : null}
          {!telegram && phone && view.mode === "self" ? (
            <p className="mx-auto mt-4 max-w-80 card px-3.5 py-2.5 text-footnote text-balance text-ink-2">
              {t("messaging.whatsapp.ownPhone")}
            </p>
          ) : null}
          <Live
            label={t(`messaging.${view.app}.waiting`)}
            left={telegram || (left !== null && left < 60_000) ? left : null}
          />
          {telegram && phone ? (
            <div className="mt-1 flex justify-center">
              <Button variant="quiet" onClick={() => setCodeShown((was) => !was)}>
                {codeShown ? t("messaging.telegram.hideCode") : t("messaging.telegram.showCode")}
              </Button>
            </div>
          ) : null}
        </div>
      );
    }
    case "saving":
      return <Live label={t(`messaging.${view.app}.saving`, { name })} left={null} />;
    case "expired":
      return (
        <>
          <p className="text-footnote text-pretty text-ink-2">
            <span className="block font-medium text-ink">{t("messaging.code.expired")}</span>
            {t("messaging.code.expiredBody")}
          </p>
          <Buttons>
            <Button variant="primary" busy={busy} onClick={onStart} data-new-code>
              {t("messaging.code.newCode")}
            </Button>
          </Buttons>
        </>
      );
    case "failed":
      return (
        <>
          <p role="alert" className="text-footnote text-pretty text-ink-2">
            <span className="block font-medium text-danger">
              {t(`messaging.${view.app}.failedTitle`)}
            </span>
            {t(view.failure, { name })}
          </p>
          <Buttons>
            <Button variant="primary" busy={busy} onClick={onStart} data-again>
              {t(`messaging.${view.app}.again`)}
            </Button>
          </Buttons>
        </>
      );
  }
}
