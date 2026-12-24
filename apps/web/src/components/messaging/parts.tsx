import type { MessagingOverview } from "@novogent/api/schemas/messaging";
import type { BotFaceState } from "@novogent/tokens";
import { channelStatus, countdown, linkSteps, type ChannelSetupsState } from "@novogent/core";
import { useChannelCheck, useMessagingWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { useSyncExternalStore, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";

import { PlatformBadge } from "./glyph";

export { CHANNEL_NAMES, channelIssue } from "@novogent/core";
export { useMessagingWords, useNow } from "@novogent/core/queries";

/** The Bot a setup screen is about. */
export interface ScreenBot {
  id: string;
  name: string;
  hue: number;
}

/** What each channel's screen gets: the Bot, how its channels stand and the setups in flight. */
export interface SetupScreenProps {
  bot: ScreenBot;
  overview: MessagingOverview;
  setups: ChannelSetupsState;
  /** The channel's status, check, people and turn-off, shown once it is set up. */
  connected: ReactNode;
}

const PHONE = "(pointer: coarse) and (max-width: 899px)";

/**
 * A phone in the hand: it cannot scan its own screen, so a setup leads with the button that opens
 * the app instead of the code.
 */
export function usePhone(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(PHONE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}

/** The Bot's face with the channel's badge at its corner. */
export function SetupHero({
  botId,
  hue,
  platform,
  state = "idle",
  size = 84,
}: {
  botId: string;
  hue: number;
  platform: string;
  state?: BotFaceState;
  size?: number;
}) {
  return (
    <div className="relative mx-auto w-fit">
      <BotFace botId={botId} hue={hue} size={size} state={state} />
      <span className="absolute -end-1.5 -bottom-1 animate-pop">
        <PlatformBadge platform={platform} size={Math.round(size * 0.36)} />
      </span>
    </div>
  );
}

export function Heading({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="mt-5 text-center">
      <h2 className="font-heading text-title text-balance">{title}</h2>
      {children ? (
        <p className="mx-auto mt-1.5 max-w-80 text-subhead text-balance text-ink-2">{children}</p>
      ) : null}
    </div>
  );
}

/** Numbered steps to follow on the phone. */
function Steps({ steps }: { steps: { key: string; text: ReactNode }[] }) {
  return (
    <ol className="mx-auto mt-6 max-w-80 space-y-2.5">
      {steps.map((step, index) => (
        <li key={step.key} className="flex items-baseline gap-3 text-subhead text-ink-2">
          <span
            aria-hidden
            className="grid size-5.5 flex-none -translate-y-px place-items-center rounded-full bg-fill-2 text-caption font-semibold text-ink tabular-nums"
          >
            {index + 1}
          </span>
          <span className="min-w-0 text-pretty">{step.text}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The steps that link an app by its code, in `Steps`. A phone cannot scan its own screen, so on a
 * phone Telegram opens from a button instead; `name` is the Bot the person goes back to.
 */
export function LinkSteps({
  app,
  phone = false,
  name = "",
}: {
  app: "telegram" | "whatsapp";
  phone?: boolean;
  name?: string;
}) {
  const { t } = useTranslation();
  return <Steps steps={linkSteps(app, phone).map((key) => ({ key, text: t(key, { name }) }))} />;
}

/** "Waiting for Telegram · 9:41": a breathing light so the person knows it listens. */
export function Live({ label, left }: { label: string; left: number | null }) {
  const { t } = useTranslation();
  const low = left !== null && left < 60_000;
  return (
    <div className="mt-5 flex items-center justify-center gap-2.5 text-footnote" role="status">
      <span aria-hidden className="relative flex size-2">
        <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-60 [animation-duration:1.6s]" />
        <span className="relative size-2 rounded-full bg-accent" />
      </span>
      <span className="text-shimmer font-medium">{label}</span>
      {left !== null ? (
        <span
          className={`tabular-nums transition-colors ${low ? "text-ink" : "text-ink-2"}`}
          aria-label={t("messaging.code.expiresIn", { time: countdown(left) })}
        >
          {countdown(left)}
        </span>
      ) : null}
    </div>
  );
}

/** A link out to Telegram or WhatsApp, styled as the screen's main button. */
export function OpenLink({
  href,
  children,
  primary = true,
}: {
  href: string;
  children: ReactNode;
  primary?: boolean;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={buttonVariants({ variant: primary ? "primary" : "secondary", size: "lg" })}
    >
      {children}
    </a>
  );
}

/** The channel's status as a pill: a green light when on, amber while it settles, red when stuck. */
export function StatusPill({ channel }: { channel: Parameters<typeof channelStatus>[0] }) {
  const words = useMessagingWords();
  const { tone } = channelStatus(channel);
  const dot =
    tone === "on"
      ? "bg-success"
      : tone === "settling"
        ? "animate-pulse bg-warning"
        : tone === "problem"
          ? "bg-danger"
          : "bg-fill-3";
  return (
    <p
      role="status"
      className="mx-auto mt-2 inline-flex max-w-full items-center gap-2 rounded-full bg-fill-1 px-3.5 py-1.5 text-footnote text-ink-2"
    >
      <span aria-hidden className={`size-2 flex-none rounded-full ${dot}`} />
      <span className="truncate">{words.channel(channel)}</span>
    </p>
  );
}

/** Hermes's own check of the channel, said in words under the button. */
export function CheckChannel({
  botId,
  channel,
  name,
}: {
  botId: string;
  /** Hermes's id for the platform. */
  channel: string;
  name: string;
}) {
  const { t } = useTranslation();
  const { checking, check, said } = useChannelCheck(botId, channel, name);
  return (
    <div className="mt-4 flex flex-col items-center gap-1">
      <Button data-check onClick={check} busy={checking}>
        {checking ? t("messaging.check.working") : t("messaging.check.action")}
      </Button>
      <p
        role="status"
        className="min-h-5 max-w-80 text-center text-footnote text-pretty text-ink-2"
      >
        {said}
      </p>
    </div>
  );
}
