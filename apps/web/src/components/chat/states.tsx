import type { RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Skeleton, SkeletonGroup } from "@novogent/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import {
  CalendarClock,
  CalendarDays,
  Lightbulb,
  Mail,
  Newspaper,
  PenLine,
  type LucideIcon,
} from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { LinkRow, ListGroup } from "@/components/settings/list";
import { EmptyState } from "@/components/states";
import { useTopics, type ShownStarter, type StarterPicture } from "@novogent/core/queries";
import { useTopicName } from "@/components/topics/use-topics";

import { usePaneId } from "./pane";

const PICTURES: Record<StarterPicture, LucideIcon> = {
  own: PenLine,
  plan: CalendarDays,
  explain: Lightbulb,
  write: PenLine,
  news: Newspaper,
  email: Mail,
  week: CalendarClock,
};

/** The ways to start the chat: each button puts its message in the box, for the person to finish. */
export function Starters({
  starters,
  onStarter,
  className = "",
}: {
  starters: readonly ShownStarter[];
  onStarter: (message: string) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  if (starters.length === 0) return null;
  return (
    <ul
      aria-label={t("chat.starters.label")}
      data-starters
      className={`flex flex-wrap gap-2 ${className}`}
    >
      {starters.map(({ label, message, picture }, index) => {
        const Icon = PICTURES[picture];
        return (
          <li
            key={index}
            className="animate-rise"
            style={{ animationDelay: `${200 + 50 * index}ms` }}
          >
            <button
              type="button"
              onClick={() => onStarter(message)}
              className="pressable inline-flex min-h-11 items-center gap-2 rounded-full bg-fill-1 px-4 text-start text-subhead hover:bg-fill-2"
            >
              <Icon aria-hidden className="size-4 shrink-0 text-accent" />
              <span className="text-balance">{label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A chat with nothing in it yet: the Bot's face, hello, its role and a few ways to start. A Bot made
 * by chat asks what it should do instead, with a few jobs to start from.
 */
export function EmptyChat({
  botId,
  hue,
  name,
  role,
  settingUp = false,
  starters,
  onStarter,
}: {
  botId: string;
  hue: number;
  name: string;
  role?: string;
  settingUp?: boolean;
  starters: readonly ShownStarter[];
  onStarter: (message: string) => void;
}) {
  const { t } = useTranslation();
  const line = settingUp ? t("chat.setup.hint") : role;
  return (
    <div
      className="flex flex-col items-center gap-3 pt-16 text-center"
      data-setup={settingUp || undefined}
    >
      <BotFace botId={botId} hue={hue} size={96} className="animate-pop" />
      <p className="animate-rise text-title text-balance [animation-delay:120ms]">
        {settingUp ? t("chat.setup.title", { name }) : t("chat.hello", { name })}
      </p>
      {line ? (
        <p className="animate-rise max-w-96 text-subhead text-ink-2 text-pretty [animation-delay:180ms]">
          {line}
        </p>
      ) : null}
      <Starters starters={starters} onStarter={onStarter} className="mt-4 justify-center" />
    </div>
  );
}

/** Bubble-shaped placeholders while the history is read. */
export function ChatSkeleton() {
  const { t } = useTranslation();
  return (
    <SkeletonGroup label={t("chat.loading")} className="flex flex-col gap-6 pt-6">
      {[0, 1, 2].map((index) => (
        <div key={index} className="flex flex-col gap-3">
          <Skeleton className="h-10 w-2/5 self-end rounded-xl rounded-ee-sm" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-3/5" />
        </div>
      ))}
    </SkeletonGroup>
  );
}

/** The Bot is gone (deleted, or never existed): say so and lead back to the Bots. */
export function BotGone({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const goneId = usePaneId("chat-gone");
  return (
    <div id={goneId} className="flex min-h-pane flex-col justify-center px-5">
      <h1 className="sr-only">{t("chat.notFound.title")}</h1>
      <EmptyState
        quiet
        art={<BotFace botId={botId} size={64} state="offline" />}
        title={t("chat.notFound.title")}
        action={
          <Link to="/" className={buttonVariants()}>
            {t("chat.notFound.action")}
          </Link>
        }
      >
        {t("chat.notFound.body")}
      </EmptyState>
    </div>
  );
}

/**
 * The person sees the Bot, for its work, its settings or conversations with others, and was not
 * given a chat of their own with it. The conversations they share stand below.
 */
export function ChatNotGiven({ row }: { row: RosterRow }) {
  const { t } = useTranslation();
  const name = useTopicName();
  const shared = useTopics(row.id, { enabled: row.can.share }).data ?? [];
  return (
    <div data-chat-not-given className="flex min-h-pane flex-col justify-center px-5">
      <h1 className="sr-only">{row.bot.name}</h1>
      <EmptyState
        quiet
        art={<BotFace botId={row.id} hue={hueForBot(row.bot)} size={64} />}
        title={t("chat.notGiven.title", { name: row.bot.name })}
        action={
          row.can.manage || row.can.assign ? (
            <Link to="/bots/$botId/about" params={{ botId: row.id }} className={buttonVariants()}>
              {t("chat.notGiven.settings")}
            </Link>
          ) : (
            <Link to="/" className={buttonVariants()}>
              {t("chat.notFound.action")}
            </Link>
          )
        }
      >
        {t("chat.notGiven.body")}
      </EmptyState>
      {shared.length > 0 ? (
        <div className="mx-auto mt-6 w-full max-w-140">
          <ListGroup title={t("chat.notGiven.shared")}>
            {shared.map((topic) => (
              <LinkRow
                key={topic.id}
                to="/bots/$botId"
                params={{ botId: row.id }}
                search={{ topic: topic.id }}
                title={name(topic)}
              />
            ))}
          </ListGroup>
        </div>
      ) : null}
    </div>
  );
}

/** The chat cannot be opened right now; the person can try again. Offline it says only that. */
export function CantOpen({
  botId,
  hue,
  detail,
  online,
  onRetry,
}: {
  botId: string;
  hue: number;
  detail?: string | null;
  online: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="pt-10">
      <EmptyState
        quiet
        art={<BotFace botId={botId} hue={hue} size={64} state="offline" />}
        title={t(online ? "chat.cantOpen.title" : "roster.state.offlineTitle")}
        action={<Button onClick={onRetry}>{t("chat.tryAgain")}</Button>}
      >
        {online ? (detail ?? t("chat.cantOpen.body")) : t("roster.state.offlineText")}
      </EmptyState>
    </div>
  );
}
