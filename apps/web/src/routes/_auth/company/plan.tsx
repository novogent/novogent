import type { ApplyStep, PlanState, PlanView } from "@novogent/api/schemas/plans";
import { OWN_PLAN } from "@novogent/api/schemas/template-format";
import { usePlanPage } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { cn } from "@novogent/ui/lib/utils";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import {
  PartTitle,
  PlanChanges,
  PlanFigures,
  PlanParts,
  usePlan,
} from "@/components/company/company-plan";
import { PLATE } from "@/components/company/decisions";
import { PlacementReview } from "@/components/company/plan-placement";
import { Page, Section } from "@/components/page";
import { useHomeChoice } from "@/components/roster/home-choice";
import { ListGroup, Row } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, Loaded, Notice } from "@/components/states";
import { StepList, type StepState } from "@/components/step-list";
import { useMainBot } from "@/lib/use-main-bot";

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
  const { problems } = state;
  const { roster } = useShell();
  const { options } = useHomeChoice("primary");
  const page = usePlanPage({ state, view, bot, roster, options });
  const { owner, stage, steps, press, placement, busy, note, warning } = page;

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
            {page.running}
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {press && owner ? (
                <Button
                  variant="primary"
                  data-action="apply-plan"
                  disabled={!page.ready}
                  aria-describedby="plan-note"
                  busy={page.applying}
                  onClick={page.apply}
                >
                  {press}
                </Button>
              ) : null}
              <TalkButton bot={bot} />
            </div>
            <p id="plan-note" role="status" className="text-footnote text-pretty text-ink-2">
              {note}
            </p>
          </div>
        )}
      </section>

      {steps ? (
        <Section title={t("plan.steps.title")}>
          <StepList
            className="card px-4 py-1"
            steps={steps.map((step) => ({
              ...step,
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

      {warning ? (
        <Notice tone="warning" icon={<CircleAlert />}>
          {warning}
        </Notice>
      ) : null}

      <PlacementReview placement={placement} view={view} disabled={busy} />

      <PlanParts
        view={view}
        lead={view.id === OWN_PLAN ? null : <PlanChanges changes={state.changes} bot={bot} />}
        {...(owner && !steps
          ? {
              control: (each) => {
                const start = page.start(each);
                return (
                  <Switch
                    checked={start.on}
                    busy={start.busy}
                    disabled={start.disabled}
                    onCheckedChange={start.set}
                    label={t("plan.team.starts", { bot: each.name })}
                  />
                );
              },
            }
          : {})}
      />
    </>
  );
}
