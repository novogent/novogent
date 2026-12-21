import type { ApplyStep, PlanState, PlanView } from "@novogent/api/schemas/plans";
import { OWN_PLAN } from "@novogent/api/schemas/template-format";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import {
  PartTitle,
  PlanChanges,
  PlanFigures,
  PlanParts,
  planStage,
  usePlan,
} from "@/components/company/company-plan";
import { PLATE } from "@/components/company/decisions";
import { PlacementReview, usePlanPlacement } from "@/components/company/plan-placement";
import { Page, Section } from "@/components/page";
import { ListGroup, Row } from "@/components/settings/list";
import { EmptyState, Loaded, Notice } from "@/components/states";
import { StepList, type StepState } from "@/components/step-list";
import { useMainBot } from "@/lib/use-main-bot";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/plan")({
  component: PlanScreen,
});

/**
 * The company's plan, written by the main Bot from a ready-made company and agreed to here with one
 * press. The plate says where it stands and what it costs; under it what the main Bot changed and
 * why, the team with a switch for who starts, and the goals and rules. While it comes in, the steps
 * fill in on the page and go on when the person leaves.
 */
function PlanScreen() {
  const { t } = useTranslation();
  const plan = usePlan(true);
  const main = useMainBot();
  const bot = main?.name ?? t("settings.mainBot.fallback");
  return (
    <Page title={t("plan.title")} width="wide" back={{ to: "/company" }}>
      <Loaded query={plan} failed={t("plan.loadError")} rows={5}>
        {(state) =>
          state === null ? (
            <EmptyState
              id="plan-empty"
              art={main ? <BotFace botId={main.id} size={56} /> : null}
              action={
                <Link to="/company/templates" className={buttonVariants({ variant: "primary" })}>
                  {t("plan.browse")}
                </Link>
              }
            >
              {t("plan.none", { bot })}
            </EmptyState>
          ) : state.plan ? (
            <Plan key={state.plan.id} state={state} view={state.plan} bot={bot} />
          ) : (
            <EmptyState
              id="plan-broken"
              art={main ? <BotFace botId={main.id} size={56} /> : null}
              action={<TalkButton bot={bot} />}
            >
              {t("plan.broken", { bot })}
            </EmptyState>
          )
        }
      </Loaded>
    </Page>
  );
}

/** Opens the main Bot's chat, where the plan is talked over and changed. */
function TalkButton({ bot }: { bot: string }) {
  const { t } = useTranslation();
  const main = useMainBot();
  if (!main) return null;
  return (
    <Link
      to="/bots/$botId"
      params={{ botId: main.id }}
      data-action="talk-plan"
      className={buttonVariants()}
    >
      {t("plan.talk", { bot })}
    </Link>
  );
}

const STEP_STATES = {
  waiting: "next",
  working: "now",
  done: "done",
  failed: "failed",
} as const satisfies Record<ApplyStep["state"], StepState>;

function Plan({ state, view, bot }: { state: PlanState; view: PlanView; bot: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const stage = planStage(state);
  const { steps, problems, issues } = state;
  const errors = issues.filter((issue) => issue.level === "error").length;
  const joining = view.bots.filter((each) => each.start === "now" && !each.botId);
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.plans.key() });

  // What the plan made shows across the app, so every screen reads again once its run is over.
  const wasRunning = useRef(false);
  const running = steps !== null;
  useEffect(() => {
    if (wasRunning.current && !running) void queryClient.invalidateQueries();
    wasRunning.current = running;
  }, [running, queryClient]);

  const apply = useMutation({
    mutationFn: (homes: Record<string, string>) => client.plans.apply({ homes }),
    onSettled: refresh,
    onError: () => toast.error(t("plan.applyFailed")),
  });
  const setBot = useMutation({
    mutationFn: (to: { id: string; name: string; start: "now" | "later" }) =>
      client.plans.setBot({ id: to.id, start: to.start }),
    onSettled: refresh,
    onError: (_, to) => toast.error(t("plan.team.setFailed", { bot: to.name })),
  });

  const press =
    stage === "missed"
      ? t("plan.retry")
      : stage !== "applied"
        ? t("plan.apply")
        : joining.length > 0
          ? t("plan.applyMore", { count: joining.length })
          : null;
  const placement = usePlanPlacement(view, owner && !running && !!press && !errors);
  const busy = setBot.isPending || apply.isPending;
  const openLine = errors > 0 ? t("plan.open", { count: errors, bot }) : null;
  const note =
    openLine ??
    (placement.checking
      ? t("plan.placement.checking")
      : placement.enabled && placement.blocked
        ? t("plan.placement.blocked")
        : stage === "applied" && !press
          ? t("plan.applied")
          : t("plan.applyTakes"));
  const nameOf = (id: string | null) => view.bots.find((each) => each.id === id)?.name ?? id ?? "";
  const stepLabel = (step: ApplyStep) =>
    step.stage === "bot"
      ? t("plan.steps.bot", { bot: nameOf(step.bot) })
      : t(`plan.steps.${step.stage}`);
  const now = steps?.find((step) => step.state === "working");

  return (
    <>
      <section
        data-plan-stage={stage}
        className={cn(PLATE, "space-y-5 rounded-3xl p-5 min-[900px]:p-6")}
      >
        <div className="space-y-1">
          <p
            className={cn(
              "mb-2.5 inline-flex h-6 items-center rounded-full px-2.5 text-caption font-medium compact:text-footnote",
              stage === "ready" ? "bg-highlight/16 text-highlight" : "bg-fill-3",
            )}
          >
            {t(`plan.state.${stage}`, { bot })}
          </p>
          <h2 className="font-heading text-headline text-pretty break-words">
            {view.company ?? (view.id === OWN_PLAN ? t("plan.title") : view.title)}
          </h2>
          {view.id !== OWN_PLAN && view.company ? (
            <p className="text-footnote text-ink-2 compact:text-subhead">
              {t("plan.from", { title: view.title })}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <PlanFigures view={view} />
          <p className="text-footnote text-pretty text-ink-2">{t("plan.figuresNote")}</p>
        </div>
        {steps ? (
          <p role="status" className="text-subhead text-pretty">
            {now ? t("plan.steps.now", { step: stepLabel(now) }) : t("plan.steps.title")}
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {press && owner ? (
                <Button
                  variant="primary"
                  data-action="apply-plan"
                  disabled={errors > 0 || busy || placement.checking || placement.blocked}
                  aria-describedby="plan-note"
                  busy={apply.isPending}
                  onClick={() => apply.mutate(placement.homes)}
                >
                  {press}
                </Button>
              ) : null}
              <TalkButton bot={bot} />
            </div>
            <p id="plan-note" role="status" className="text-footnote text-pretty text-ink-2">
              {press && access.data && !owner ? t("plan.ownerOnly") : note}
            </p>
          </div>
        )}
      </section>

      {steps ? (
        <Section title={t("plan.steps.title")}>
          <StepList
            className="card px-4 py-1"
            steps={steps.map((step) => ({
              id: step.bot ? `${step.stage}:${step.bot}` : step.stage,
              label: stepLabel(step),
              state: STEP_STATES[step.state],
            }))}
          />
          <p className="px-1 text-footnote text-pretty text-ink-2">{t("plan.applyTakes")}</p>
        </Section>
      ) : problems.length > 0 ? (
        <ListGroup title={t("plan.missed.title")} footer={t("plan.missed.note", { bot })}>
          {problems.map(({ part, name }) => (
            <Row
              key={part}
              id={`plan-missed-${part}`}
              wrap
              icon={<CircleAlert aria-hidden className="size-5 shrink-0 text-danger" />}
              title={<PartTitle part={part} name={name} />}
            />
          ))}
        </ListGroup>
      ) : null}

      {owner && openLine && stage !== "draft" ? (
        <Notice tone="warning" icon={<CircleAlert />}>
          {openLine}
        </Notice>
      ) : null}

      <PlacementReview placement={placement} view={view} disabled={busy} />

      <PlanParts
        view={view}
        lead={view.id === OWN_PLAN ? null : <PlanChanges changes={state.changes} bot={bot} />}
        {...(owner && !steps
          ? {
              control: (each) => (
                <Switch
                  checked={each.start === "now"}
                  busy={setBot.isPending && setBot.variables.id === each.id}
                  disabled={
                    busy ||
                    placement.checking ||
                    placement.roles.some((role) => role.id === each.id && role.locked)
                  }
                  onCheckedChange={(on) =>
                    setBot.mutate({ id: each.id, name: each.name, start: on ? "now" : "later" })
                  }
                  label={t("plan.team.starts", { bot: each.name })}
                />
              ),
            }
          : {})}
      />
    </>
  );
}
