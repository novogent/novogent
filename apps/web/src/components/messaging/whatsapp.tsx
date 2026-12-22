import type { WhatsAppLink, WhatsAppMode } from "@novogent/api/schemas/messaging";
import {
  accountLabel,
  phoneLabel,
  whatsAppChatLink,
  type ChannelSetupsState,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Check, Phone, UserRound } from "lucide-react";
import { useEffect, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { Notice } from "@/components/states";

import {
  Heading,
  LinkSteps,
  Live,
  OpenLink,
  SetupHero,
  usePhone,
  useNow,
  type ScreenBot,
  type SetupScreenProps,
} from "./parts";
import { CodeFrame } from "./qr-code";

/** Link, follow and finish texting a Bot on WhatsApp. */
export function WhatsAppScreen({ bot, overview, setups, connected }: SetupScreenProps) {
  const link = setups.setups?.whatsapp;
  if (!link) {
    if (overview.channels.whatsapp.state !== "off") return <>{connected}</>;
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

function Intro({ bot, overview, setups }: Omit<SetupScreenProps, "connected">) {
  const { t } = useTranslation();
  const { id: botId, name, hue } = bot;
  const [mode, setMode] = useState<WhatsAppMode>("self");
  const [busy, setBusy] = useState(false);
  const modes: { mode: WhatsAppMode; icon: typeof Phone; title: string; body: string }[] = [
    {
      mode: "self",
      icon: UserRound,
      title: t("messaging.whatsapp.self"),
      body: t("messaging.whatsapp.selfBody", { name }),
    },
    {
      mode: "spare",
      icon: Phone,
      title: t("messaging.whatsapp.spare"),
      body: t("messaging.whatsapp.spareBody", { name }),
    },
  ];
  return (
    <div className="pt-4">
      <SetupHero botId={botId} hue={hue} platform="whatsapp" />
      <Heading title={t("messaging.whatsapp.introTitle", { name })}>
        {t("messaging.whatsapp.introBody")}
      </Heading>
      {overview.canManage ? (
        <>
          <div
            role="radiogroup"
            aria-label={t("messaging.whatsapp.which")}
            className="mt-7 card overflow-hidden"
          >
            {modes.map((option) => {
              const on = mode === option.mode;
              return (
                <button
                  key={option.mode}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-mode={option.mode}
                  tabIndex={on ? 0 : -1}
                  onClick={() => setMode(option.mode)}
                  onKeyDown={(event) => {
                    if (["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(event.key)) {
                      event.preventDefault();
                      const next = option.mode === "self" ? "spare" : "self";
                      setMode(next);
                      const sibling =
                        event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
                          `[data-mode="${next}"]`,
                        );
                      sibling?.focus();
                    }
                  }}
                  className="flex min-h-16 w-full items-center gap-3.5 px-4 py-3 text-start transition-colors select-none not-first:separator-t hover:bg-fill-1"
                >
                  <span
                    className={`grid size-9 flex-none place-items-center rounded-full transition-colors duration-200 ${on ? "bg-accent text-accent-ink" : "bg-accent-soft text-ink"}`}
                  >
                    <option.icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-subhead font-medium text-ink">{option.title}</span>
                    <span className="block text-footnote text-pretty text-ink-2">
                      {option.body}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={`grid size-5.5 flex-none place-items-center rounded-full transition-[background-color,box-shadow] duration-200 ${on ? "bg-accent text-accent-ink" : "ring-[1.5px] ring-line-strong ring-inset"}`}
                  >
                    {on ? <Check className="size-3.5 animate-pop" strokeWidth={3} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-7">
            <Button
              variant="primary"
              size="lg"
              data-whatsapp-start
              busy={busy}
              onClick={async () => {
                setBusy(true);
                await setups.startWhatsApp(mode);
                setBusy(false);
              }}
            >
              {t("messaging.whatsapp.start")}
            </Button>
            <p className="mx-auto mt-3 max-w-80 text-center text-footnote text-balance text-ink-2">
              {t("messaging.whatsapp.risk")}
            </p>
          </div>
        </>
      ) : (
        <Notice className="mt-8 text-center">{t("messaging.ownerOnly")}</Notice>
      )}
    </div>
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
  const size = phone ? 224 : 256;
  const now = useNow(link.phase === "waiting");
  const left = link.expiresAt === null ? null : Math.max(0, link.expiresAt - now);
  const expired = link.phase === "expired" || left === 0;
  const ready = link.phase === "waiting" && link.qr !== null;
  // The first link downloads WhatsApp's bridge, which takes a minute: say so only once it is slow.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (ready || expired) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(timer);
  }, [ready, expired]);
  return (
    <div className="pt-2 text-center">
      <h2 className="text-title text-balance">
        {expired ? t("messaging.code.expired") : t("messaging.whatsapp.scanTitle")}
      </h2>
      <p className="mx-auto mt-1 max-w-80 text-subhead text-balance text-ink-2">
        {expired
          ? t("messaging.code.expiredBody")
          : link.mode === "spare"
            ? t("messaging.whatsapp.scanSpare", { name })
            : t("messaging.whatsapp.scanSelf", { name })}
      </p>
      <CodeFrame
        qr={ready ? link.qr : null}
        size={size}
        expired={expired}
        face={<BotFace botId={botId} hue={hue} size={52} state={expired ? "idle" : "working"} />}
        onNewCode={() => void setups.startWhatsApp(link.mode)}
        className="mt-6"
      />
      {slow && !ready && !expired ? (
        <p className="mt-3 animate-fade text-footnote text-ink-2">{t("messaging.code.slow")}</p>
      ) : null}
      {!expired ? (
        <div className="text-start">
          <LinkSteps app="whatsapp" />
        </div>
      ) : null}
      {phone && link.mode === "self" && !expired ? (
        <p className="mx-auto mt-4 max-w-80 card px-3.5 py-2.5 text-footnote text-balance text-ink-2">
          {t("messaging.whatsapp.ownPhone")}
        </p>
      ) : null}
      {ready && !expired ? (
        <Live
          label={t("messaging.whatsapp.waiting")}
          left={left !== null && left < 60_000 ? left : null}
        />
      ) : null}
      <div className="mt-1 flex justify-center">
        <Button variant="quiet" data-cancel onClick={setups.cancelWhatsApp}>
          {t("messaging.cancel")}
        </Button>
      </div>
    </div>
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
    <div className="flex flex-col items-center pt-8 pb-2 text-center">
      <SetupHero
        botId={botId}
        hue={hue}
        platform="whatsapp"
        state={done ? "done" : "working"}
        size={96}
      />
      <div role="status" className="w-full">
        {done ? (
          <div className="animate-rise">
            <Heading title={t("messaging.whatsapp.doneTitle", { name })}>
              {link.mode === "spare"
                ? number
                  ? t("messaging.whatsapp.doneSpareAt", { number })
                  : t("messaging.whatsapp.doneSpare")
                : t("messaging.whatsapp.doneSelf")}
            </Heading>
          </div>
        ) : (
          <Heading
            title={<span className="text-shimmer">{t("messaging.whatsapp.saving", { name })}</span>}
          >
            {account
              ? t("messaging.whatsapp.savingAs", { account })
              : t("messaging.whatsapp.savingBody")}
          </Heading>
        )}
      </div>
      <div
        className={`mt-8 grid w-full gap-2 ${done ? "animate-rise" : "invisible"}`}
        aria-hidden={!done}
      >
        {link.account?.phone ? (
          <OpenLink href={whatsAppChatLink(link.account.phone)}>
            {t("messaging.whatsapp.openChat")}
          </OpenLink>
        ) : null}
        <Button size="lg" data-done onClick={setups.cancelWhatsApp} tabIndex={done ? 0 : -1}>
          {t("messaging.done")}
        </Button>
      </div>
    </div>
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
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col items-center pt-6 text-center" role="alert">
      <SetupHero botId={botId} hue={hue} platform="whatsapp" state="error" />
      <Heading title={t("messaging.whatsapp.failedTitle")}>
        {t(`messaging.whatsapp.failure.${link.failure ?? "unknown"}`, { name })}
      </Heading>
      <div className="mt-8 grid w-full gap-2">
        <Button
          variant="primary"
          size="lg"
          data-again
          busy={busy}
          onClick={async () => {
            setBusy(true);
            await setups.startWhatsApp(link.mode);
            setBusy(false);
          }}
        >
          {t("messaging.whatsapp.again")}
        </Button>
        <Button size="lg" onClick={setups.cancelWhatsApp}>
          {t("messaging.goBack")}
        </Button>
      </div>
    </div>
  );
}
