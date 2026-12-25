import type { StepEvent } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import {
  AlarmClock,
  Bot,
  ChevronRight,
  GraduationCap,
  KeyRound,
  ListChecks,
  ListTodo,
  ListTree,
  Monitor,
  Network,
  NotebookPen,
  Scale,
  ScanQrCode,
  SlidersHorizontal,
  ScrollText,
  Send,
  Sparkles,
  Target,
  UsersRound,
  Wallet,
} from "lucide-react";
import { lazy, Suspense, useContext } from "react";

import { EscalationCard } from "@/components/company/decisions";
import { ReviewCard } from "@/components/company/review-card";

import { PageButton } from "./page-card";
import { SnapshotsContext } from "./restore";
import { OfferCard } from "./offer-card";
import { ScanCard } from "./scan-card";
import { SecretCard } from "./secret-card";
import { ShareCard } from "./share-card";

// A Bot asks for its computer to be taken over now and then, so the card and the computer status
// it reads load on first use rather than with every chat.
const TakeoverCard = lazy(() =>
  import("@/components/company/takeover-card").then((module) => ({
    default: module.TakeoverCard,
  })),
);

const LessonCard = lazy(() =>
  import("@/components/lessons/lesson-card").then((module) => ({ default: module.LessonCard })),
);

const StepPlan = lazy(() =>
  import("@/components/plans/plan-line").then((module) => ({ default: module.StepPlan })),
);

const ICONS = {
  routine: AlarmClock,
  task: ListTodo,
  plan: ListTree,
  setup: Sparkles,
  escalation: Scale,
  draft: Send,
  takeover: Monitor,
  review: ListChecks,
  secret: KeyRound,
  scan: ScanQrCode,
  settings: SlidersHorizontal,
  share: UsersRound,
  goal: Target,
  bot: Bot,
  policy: ScrollText,
  rule: NotebookPen,
  budget: Wallet,
  organization: Network,
  lesson: GraduationCap,
} as const satisfies Record<StepEvent["event"], unknown>;

/**
 * A routine the Bot set up, a task it opened, the Bot it became when made by chat, or what it
 * changed through a Novogent action (opening the page that shows it), as one quiet line in the
 * reply where it happened; a decision it brought to a person, options it asked them to review,
 * its request to have its computer taken over, its request for a secret or for a code to scan,
 * the settings it offers, or its question whether others may know a sentence, is a card to answer, and what it learned is a card with an undo.
 */
export function EventLine({ event, botId }: { event: StepEvent; botId: string }) {
  // The chat a request for a secret or a scan was made in names it to the server; a group has none.
  const chat = useContext(SnapshotsContext);
  if (event.event === "secret" && event.call && chat)
    return <SecretCard botId={chat.botId} topic={chat.topic} callId={event.call} />;
  if (event.event === "scan" && event.call && chat)
    return <ScanCard botId={chat.botId} topic={chat.topic} callId={event.call} />;
  if (event.event === "settings" && event.call && chat)
    return <OfferCard botId={chat.botId} topic={chat.topic} callId={event.call} />;
  if (event.event === "share" && event.call && chat)
    return <ShareCard botId={chat.botId} topic={chat.topic} callId={event.call} />;
  if ((event.event === "escalation" || event.event === "draft") && event.decision)
    return <EscalationCard decisionId={event.decision} title={event.title} />;
  if (event.event === "review" && event.decision)
    return <ReviewCard decisionId={event.decision} title={event.title} />;
  if (event.event === "takeover" && event.decision)
    return (
      <Suspense fallback={<div aria-hidden className="h-32 max-w-full rounded-xl bg-fill-1" />}>
        <TakeoverCard decisionId={event.decision} title={event.title} />
      </Suspense>
    );
  const line = <PlainLine event={event} botId={botId} />;
  // A group has no chat of its own Bot, and its line names the work alone.
  if (event.event === "plan" && chat)
    return (
      <Suspense fallback={line}>
        <StepPlan
          botId={chat.botId}
          title={event.title}
          {...(event.at === undefined ? {} : { at: event.at })}
          fallback={line}
        />
      </Suspense>
    );
  if (event.event === "lesson" && event.lesson)
    return (
      <Suspense fallback={<div aria-hidden className="h-32 max-w-full rounded-xl bg-fill-1" />}>
        <LessonCard id={event.lesson} botId={botId} fallback={line} />
      </Suspense>
    );
  return line;
}

function PlainLine({ event, botId }: { event: StepEvent; botId: string }) {
  const { t } = useTranslation();
  const Icon = ICONS[event.event];
  return (
    <div
      data-event={event.event}
      className="flex min-h-11 max-w-full items-center gap-3 rounded-xl bg-fill-1 py-1.5 pe-1.5 ps-2"
    >
      <span className="grid size-8 flex-none place-items-center rounded-md bg-accent-soft text-accent">
        <Icon aria-hidden className="size-4" strokeWidth={2} />
      </span>
      <p className="min-w-0 flex-1 text-subhead">
        {event.event === "setup" ? (
          <span className="font-medium">
            {event.title
              ? t("chat.events.setupNamed", { name: event.title })
              : t("chat.events.setup")}
          </span>
        ) : (
          <>
            <span className="font-medium">
              {event.event === "escalation" || event.event === "draft"
                ? t("company.decisions.detailTitle")
                : event.event === "takeover" ||
                    event.event === "review" ||
                    event.event === "secret" ||
                    event.event === "scan" ||
                    event.event === "settings" ||
                    event.event === "share"
                  ? t(`steps.${event.event}.done`)
                  : t(`chat.events.${event.event}`)}
            </span>
            {event.title ? <span className="text-ink-2"> · {event.title}</span> : null}
          </>
        )}
      </p>
      {event.page ? (
        <PageButton page={event.page}>{t("chat.pages.open")}</PageButton>
      ) : event.event === "routine" ? (
        <Link
          to="/bots/$botId/routines"
          params={{ botId }}
          className={cn(buttonVariants({ variant: "accent" }), "gap-0.5 px-3")}
        >
          {t("chat.events.seeRoutines")}
          <ChevronRight aria-hidden />
        </Link>
      ) : event.event === "setup" ? (
        <Link
          to="/bots/$botId/about"
          params={{ botId }}
          className={cn(buttonVariants({ variant: "accent" }), "gap-0.5 px-3")}
        >
          {t("chat.events.seePage")}
          <ChevronRight aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}
