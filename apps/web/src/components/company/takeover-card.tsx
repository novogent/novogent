import type { DecisionView } from "@novogent/api/schemas/company";
import type { TakeoverState } from "@novogent/core";
import { useTakeover } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { Monitor } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { PAGE_VIEWER } from "@/components/computer/screen-stream";
import { ASK_BUTTON, ASK_TEXT, AskFrame, useAsker } from "@/components/for-you/ask-card";
import { useBotNames } from "@/lib/use-bot-names";

import { DecisionChat } from "./decisions";
import { useRuleError } from "./rule-sheet";

/**
 * A Bot's request for a person to take its computer over for one step, where it asked (its chat),
 * For you and the Hub, drawn as a permission card: the Bot's face and name, the step in its words
 * and the one thing to do now. Taking over opens the computer in this page's control; giving it
 * back there (or here) tells the Bot to carry on, and Not now tells it to go on without the step.
 */
export function TakeoverCard({
  decisionId,
  title,
  initial,
}: {
  decisionId: string;
  title: string | null;
  initial?: DecisionView;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const takeover = useTakeover({
    decisionId,
    initial,
    viewer: PAGE_VIEWER,
    botName: useBotNames(),
    ruleError: useRuleError(),
    open: (botId) =>
      void navigate({ to: "/bots/$botId/computer", params: { botId }, search: { watch: true } }),
  });
  const { view, waiting, state, name, line } = takeover;
  const step = view?.title ?? title ?? "";
  const asker = useAsker(view?.bot ?? null, view?.createdAt ?? null);

  return (
    <section
      data-event="takeover"
      data-decision={decisionId}
      data-state={state.kind}
      aria-label={view ? t("computer.ask.title", { name }) : step}
    >
      <AskFrame
        face={
          view?.bot ? (
            <BotFace
              botId={asker.id}
              hue={asker.hue}
              size={40}
              state={waiting ? "waiting" : "done"}
            />
          ) : (
            <span className="grid size-10 place-items-center rounded-full bg-fill-2 text-ink">
              <Monitor aria-hidden className="size-4.5" />
            </span>
          )
        }
        name={
          view?.bot && initial ? (
            <DecisionChat bot={view.bot} topic={view.topic}>
              {name}
            </DecisionChat>
          ) : view?.bot ? (
            name
          ) : (
            t("computer.title")
          )
        }
        meta={view ? asker.meta : t("common.loading")}
        kind="permission"
        text={step}
        detail={view?.detail}
        status={
          line ? (
            <p role="status" className={cn("mt-1.5 text-pretty text-ink-2", ASK_TEXT.line)}>
              {line}
            </p>
          ) : null
        }
        actions={
          waiting && state.kind !== "loading" ? (
            <Actions
              state={state}
              name={name}
              busy={takeover.busy}
              onTake={takeover.take}
              onOpen={takeover.open}
              onGiveBack={takeover.giveBack}
              onDecline={takeover.decline}
            />
          ) : null
        }
      />
    </section>
  );
}

function Actions({
  state,
  name,
  busy,
  onTake,
  onOpen,
  onGiveBack,
  onDecline,
}: {
  state: TakeoverState;
  name: string;
  busy: boolean;
  onTake: (start: boolean) => void;
  onOpen: () => void;
  onGiveBack: () => void;
  onDecline: () => void;
}) {
  const { t } = useTranslation();
  const notNow = (
    <Button
      data-takeover-action="decline"
      disabled={busy}
      onClick={onDecline}
      className={ASK_BUTTON}
    >
      {t("computer.ask.notNow")}
    </Button>
  );
  const main = cn(ASK_BUTTON, "px-4.5");
  switch (state.kind) {
    case "waiting":
      return (
        <>
          <Button
            variant="primary"
            data-takeover-action="take-over"
            disabled={busy}
            aria-busy={busy || undefined}
            onClick={() => onTake(false)}
            className={main}
          >
            {t("computer.actions.takeOver")}
          </Button>
          {notNow}
        </>
      );
    case "off":
      return (
        <>
          <Button
            variant="primary"
            data-takeover-action="turn-on"
            disabled={busy || state.blocked}
            aria-busy={busy || undefined}
            onClick={() => onTake(true)}
            className={main}
          >
            {busy ? t("computer.off.turningOn") : t("computer.ask.turnOn")}
          </Button>
          {notNow}
        </>
      );
    case "yours":
      return (
        <>
          <Button variant="primary" data-takeover-action="open" onClick={onOpen} className={main}>
            {t("computer.ask.open")}
          </Button>
          <Button
            data-takeover-action="give-back"
            disabled={busy}
            onClick={onGiveBack}
            className={ASK_BUTTON}
          >
            {t("computer.actions.giveBackTo", { name })}
          </Button>
        </>
      );
    case "someone":
      return (
        <Button data-takeover-action="watch" onClick={onOpen} className={ASK_BUTTON}>
          {t("computer.actions.watch")}
        </Button>
      );
    case "unavailable":
      return notNow;
    default:
      return null;
  }
}
