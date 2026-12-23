import type { Bot } from "@novogent/api/schemas/bots";
import type { SetupState, WorkspacePurpose } from "@novogent/api/schemas/setup";
import { botDraftFromTemplate, isFresh, newBotInput } from "@novogent/core";
import { useLanguage, useTranslation, type Language } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { DoneScene } from "@/components/onboarding/done-scene";
import { SetupWait } from "@/components/onboarding/getting-ready";
import { PurposeStep } from "@/components/onboarding/purpose-step";
import { useStep } from "@/components/onboarding/setup";
import { StepFrame } from "@/components/onboarding/step";
import { LoadError } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/welcome/done")({ component: DoneScreen });

/** A fresh workspace gets its main Bot once. Only an explicit choice starts a turn in its chat. */
function DoneScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setup, state } = useStep("done");
  const [purpose, choose] = useState<WorkspacePurpose | null>();
  const [shaped, setShaped] = useState<Bot | null>(null);
  const start = useMutation({
    mutationFn: (selected: WorkspacePurpose) => client.setup.begin({ language, purpose: selected }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.settings.key() }),
  });
  const { mutate: begin } = start;
  const shaping = useRef(false);
  const fresh = state !== undefined && isFresh(state);
  const ask = fresh && state.model !== "missing" && purpose === undefined && !shaped;

  useEffect(() => {
    if (!state?.canSetUp || !fresh || ask || shaping.current) return;
    shaping.current = true;
    void shapeMainBot(state, language)
      .then(
        (bot) => {
          // The chat shows the Bot as saved before the list is read again.
          queryClient.setQueryData<Bot[]>(orpc.bots.list.queryKey(), (list) =>
            list?.map((each) => (each.id === bot.id ? bot : each)),
          );
          return bot;
        },
        () => {
          toast.error(t("onboarding.done.lookFailed"));
          return state.main;
        },
      )
      .then((bot) => {
        setShaped(bot);
        void queryClient.invalidateQueries({ queryKey: orpc.setup.key() });
        if (purpose && state.model !== "missing") {
          begin(purpose);
          return;
        }
        // Nothing is sent without a choice; the Bot still leads the setup once the owner writes.
        // Settings, Setup starts it where this call did not arrive.
        void client.setup.startOnboarding({ purpose: null }).catch(() => {});
      });
  }, [state, fresh, ask, purpose, begin, t, language, queryClient]);

  if (!state) return setup.data ? null : <SetupWait setup={setup} />;
  if (ask) return <PurposeStep onChoose={choose} />;
  if ((fresh && !shaped) || start.isPending) return <SetupWait setup={setup} />;

  const bot = shaped ?? state.main;
  const chat = () =>
    void navigate({ to: "/bots/$botId", params: { botId: bot.id }, replace: true });
  if (start.isError && state.model !== "missing") {
    const selected = start.variables;
    return (
      <StepFrame
        title={t(`onboarding.purpose.${selected}.title`)}
        body={t(`onboarding.purpose.${selected}.body`)}
        onSkip={chat}
      >
        <LoadError
          message={t("onboarding.done.setupFailed", { name: bot.name })}
          onRetry={() => begin(selected)}
        />
      </StepFrame>
    );
  }
  return <DoneScene bot={bot} needsModel={state.model === "missing"} onStart={chat} />;
}

/** Gives the main Bot its own name, look and habits, from its ready-made role. */
async function shapeMainBot(state: SetupState, language: Language): Promise<Bot> {
  const role = await client.templates.role({ id: "main", language });
  const saved = await client.botAdmin.update({
    botId: state.main.id,
    ...newBotInput(botDraftFromTemplate(role, [])),
  });
  return saved.bot;
}
