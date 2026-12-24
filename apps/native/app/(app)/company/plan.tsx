import type { ApplyStep, PlanState, PlanView } from "@novogent/api/schemas/plans";
import { OWN_PLAN } from "@novogent/api/schemas/template-format";
import { usePlanPage } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, Loaded, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { CircleAlert } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import {
  PlanCard,
  PlanChanges,
  PlanFigures,
  PlanParts,
  PlanPlate,
  TalkButton,
  useMainBot,
  useMainName,
  usePartTitle,
  usePlan,
} from "@/components/company/company-plan";
import { PlatePill } from "@/components/company/decisions";
import { PlacementReview } from "@/components/company/plan-placement";
import { useHomeChoice } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";
import { StepList, type StepState } from "@/components/step-list";
import { useRoomy } from "@/lib/device";
import { back, go } from "@/lib/go";

/**
 * The company's plan, written by the main Bot from a ready-made company and agreed to here with one
 * press. The plate says where it stands and what it costs; under it what the main Bot changed and
 * why, the team with a switch for who starts, and the goals and rules. While it comes in, the steps
 * fill in on the page and go on when the person leaves.
 */
export default function PlanRoute() {
  const { t } = useTranslation();
  const plan = usePlan(true);
  const main = useMainBot();
  const bot = useMainName();
  const art = main ? <BotFace botId={main.id} size={56} /> : null;
  return (
    <Page title={t("plan.title")} onBack={() => back("/company")} full={useRoomy()}>
      <Loaded query={plan} failed={t("plan.loadError")} rows={5}>
        {(state) =>
          state === null ? (
            <EmptyState
              art={art}
              title={t("plan.none", { bot })}
              action={
                <Button
                  testID="browse-templates"
                  variant="primary"
                  onPress={() => go("/company/templates")}
                >
                  {t("plan.browse")}
                </Button>
              }
            />
          ) : state.plan ? (
            <Plan key={state.plan.id} state={state} view={state.plan} bot={bot} />
          ) : (
            <EmptyState
              art={art}
              title={t("plan.broken", { bot })}
              action={<TalkButton bot={bot} />}
            />
          )
        }
      </Loaded>
    </Page>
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
  const partTitle = usePartTitle();
  const { roster } = useShell();
  const { options } = useHomeChoice("primary");
  const page = usePlanPage({ state, view, bot, roster, options });
  const { owner, stage, steps, press, warning } = page;
  const own = view.id === OWN_PLAN;

  return (
    <>
      <PlanPlate testID={`plan-stage-${stage}`}>
        <View className="gap-1">
          <View className="mb-1.5 items-start">
            <PlatePill waiting={stage === "ready"}>{t(`plan.state.${stage}`, { bot })}</PlatePill>
          </View>
          <Text size="headline" accessibilityRole="header">
            {view.company ?? (own ? t("plan.title") : view.title)}
          </Text>
          {!own && view.company ? (
            <Text size="footnote" tone="ink-2">
              {t("plan.from", { title: view.title })}
            </Text>
          ) : null}
        </View>
        <PlanFigures view={view} />
        {steps ? (
          <Text size="subhead" accessibilityLiveRegion="polite">
            {page.running}
          </Text>
        ) : (
          <View className="gap-3">
            <View className="flex-row flex-wrap gap-2">
              {press && owner ? (
                <Button
                  testID="apply-plan"
                  variant="primary"
                  disabled={!page.ready}
                  busy={page.applying}
                  accessibilityHint={page.note}
                  onPress={page.apply}
                >
                  {press}
                </Button>
              ) : null}
              <TalkButton bot={bot} />
            </View>
            <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
              {page.note}
            </Text>
          </View>
        )}
      </PlanPlate>

      {steps ? (
        <View className="gap-1.5">
          <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
            {t("plan.steps.title")}
          </Text>
          <PlanCard>
            <StepList steps={steps.map((step) => ({ ...step, state: STEP_STATES[step.state] }))} />
          </PlanCard>
          <Text size="footnote" tone="ink-2" className="px-1">
            {t("plan.applyTakes")}
          </Text>
        </View>
      ) : state.problems.length > 0 ? (
        <ListGroup title={t("plan.missed.title")} footer={t("plan.missed.note", { bot })}>
          {state.problems.map(({ part, name }) => (
            <Row
              key={part}
              testID={`plan-missed-${part}`}
              leading={<Icon icon={CircleAlert} size={20} tone="danger" />}
              title={partTitle(part, name)}
            />
          ))}
        </ListGroup>
      ) : null}

      {warning ? (
        <Notice tone="warning" icon={CircleAlert}>
          {warning}
        </Notice>
      ) : null}

      <PlacementReview placement={page.placement} view={view} disabled={page.busy} />

      <PlanParts
        view={view}
        lead={own ? null : <PlanChanges changes={state.changes} bot={bot} />}
        control={
          owner && !steps
            ? (each) => {
                const start = page.start(each);
                return (
                  <Switch
                    testID={`plan-start-${each.id}`}
                    checked={start.on}
                    busy={start.busy}
                    disabled={start.disabled}
                    onCheckedChange={start.set}
                    label={t("plan.team.starts", { bot: each.name })}
                  />
                );
              }
            : undefined
        }
      />
    </>
  );
}
