import { useMeetMainBot } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { DoneScene } from "@/components/onboarding/done-scene";
import { SetupWait } from "@/components/onboarding/getting-ready";
import { NameStep } from "@/components/onboarding/name-step";
import { PurposeStep } from "@/components/onboarding/purpose-step";
import { useStep } from "@/components/onboarding/setup";
import { StepFrame } from "@/components/onboarding/step";
import { LoadError } from "@/components/states";

export const Route = createFileRoute("/_auth/welcome/done")({ component: DoneScreen });

/** A fresh workspace gets its main Bot once. Only an explicit choice starts a turn in its chat. */
function DoneScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setup, state } = useStep("done");
  const meet = useMeetMainBot(state);
  const { stage, bot, draft, failed } = meet;

  if (!state || !bot) return setup.data ? null : <SetupWait setup={setup} />;
  if (stage === "name" && draft)
    return <NameStep botId={bot.id} draft={draft} onName={meet.setName} />;
  if (stage === "purpose") return <PurposeStep onChoose={meet.choose} />;
  if (stage === "wait") return <SetupWait setup={setup} />;

  const chat = () =>
    void navigate({ to: "/bots/$botId", params: { botId: bot.id }, replace: true });
  if (failed) {
    return (
      <StepFrame
        title={t(`onboarding.purpose.${failed}.title`)}
        body={t(`onboarding.purpose.${failed}.body`)}
        onSkip={chat}
      >
        <LoadError
          message={t("onboarding.done.setupFailed", { name: bot.name })}
          onRetry={meet.retry}
        />
      </StepFrame>
    );
  }
  return <DoneScene bot={bot} needsModel={meet.needsModel} onStart={chat} />;
}
