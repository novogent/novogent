import type { DecisionView } from "@novogent/api/schemas/company";
import { takeoverState, type TakeoverState } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Monitor } from "lucide-react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { PAGE_VIEWER } from "@/components/computer/screen-stream";
import { ASK_BUTTON, ASK_TEXT, AskFrame, useAsker } from "@/components/for-you/ask-card";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

import { DecisionChat, useAnswer } from "./decisions";
import { refreshDecisionLists } from "@novogent/core/queries";

const codeOf = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";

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
  const queryClient = useQueryClient();
  const botName = useBotNames();
  const decision = useQuery({
    ...orpc.company.decision.queryOptions({ input: { id: decisionId } }),
    ...(initial ? { initialData: initial, staleTime: 30_000 } : {}),
    meta: { ownErrorState: true },
  });
  const view = decision.data;
  const botId = view?.bot ?? "";
  const waiting = view?.status === "pending";
  const computerInput = { botId, viewer: PAGE_VIEWER };
  const computer = useQuery({
    ...orpc.computer.status.queryOptions({ input: computerInput }),
    enabled: waiting && botId !== "",
    refetchInterval: 4000,
    meta: { ownErrorState: true },
  });
  const state = takeoverState(view, computer.data);
  const name = botName(view?.bot ?? null);
  const answer = useAnswer({ id: decisionId, bot: view?.bot ?? null });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.computer.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.company.decision.key() });
    refreshDecisionLists(orpc, queryClient);
  };
  const failed = (fallback: string) => (error: unknown) => {
    const code = codeOf(error);
    toast.error(
      code === "COMPUTER_IN_USE"
        ? t("computer.toast.inUse")
        : code === "COMPUTER_OFF"
          ? t("computer.toast.off")
          : fallback,
    );
    refresh();
  };
  const openComputer = () =>
    void navigate({ to: "/bots/$botId/computer", params: { botId }, search: { watch: true } });
  const take = useMutation({
    mutationFn: async (start: boolean) => {
      if (start) await client.computer.start(computerInput);
      return client.computer.takeOver(computerInput);
    },
    onSuccess: (next) => {
      queryClient.setQueryData(orpc.computer.status.queryKey({ input: computerInput }), next);
      openComputer();
    },
    onError: failed(t("computer.toast.takeOverFailed")),
  });
  const giveBack = useMutation({
    mutationFn: () => client.computer.giveBack({ ...computerInput, force: false }),
    onSuccess: () => {
      toast(t("computer.toast.handedBack", { name }));
      refresh();
    },
    onError: failed(t("computer.toast.giveBackFailed")),
  });
  const busy = take.isPending || giveBack.isPending || answer.isPending;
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
        status={<StateLine state={state} name={name} />}
        actions={
          waiting && state.kind !== "loading" ? (
            <Actions
              state={state}
              name={name}
              busy={busy}
              onTake={(start) => take.mutate(start)}
              onOpen={openComputer}
              onGiveBack={() => giveBack.mutate()}
              onDecline={() => answer.mutate({ choice: "declined" })}
            />
          ) : null
        }
      />
    </section>
  );
}

function StateLine({ state, name }: { state: TakeoverState; name: string }) {
  const { t } = useTranslation();
  const line = (() => {
    switch (state.kind) {
      case "yours":
        return t("computer.ask.yours", { name });
      case "someone":
        return state.name
          ? t("computer.ask.someone", { person: state.name })
          : t("computer.ask.someoneElse");
      case "off":
        return state.blocked ? t("computer.off.blocked") : t("computer.ask.off");
      case "unavailable":
        return t("computer.ask.unavailable", { name });
      case "handed-back":
        return state.by
          ? t("computer.ask.handedBack", { person: state.by })
          : t("computer.ask.handedBackSomeone", { name });
      case "declined":
        return state.by
          ? t("computer.ask.declined", { person: state.by, name })
          : t("computer.ask.declinedSomeone", { name });
      case "waiting":
      case "loading":
        return null;
    }
  })();
  if (!line) return null;
  return (
    <p role="status" className={cn("mt-1.5 text-pretty text-ink-2", ASK_TEXT.line)}>
      {line}
    </p>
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
