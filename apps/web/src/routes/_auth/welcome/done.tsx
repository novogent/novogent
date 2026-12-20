import type { Bot } from "@novogent/api/schemas/bots";
import type { SetupState } from "@novogent/api/schemas/setup";
import { botDraftFromTemplate, isFresh, newBotInput } from "@novogent/core";
import { useLanguage, useTranslation, type Language } from "@novogent/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { DoneScene } from "@/components/onboarding/done-scene";
import { SetupWait } from "@/components/onboarding/getting-ready";
import { useStep } from "@/components/onboarding/setup";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/welcome/done")({ component: DoneScreen });

/**
 * The owner of a new company meets its main Bot: the Bot takes its own name, look and habits, says
 * it is ready and starts setting up the company in its Bot Chat, where its questions wait for the
 * owner even if they leave this screen.
 */
function DoneScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [shaped, setShaped] = useState<Bot | null>(null);
  const [shaping, setShaping] = useState(false);
  const { setup, state } = useStep("done", { hold: shaping });
  const began = useRef(false);

  useEffect(() => {
    if (!state?.canSetUp || !isFresh(state) || began.current) return;
    began.current = true;
    setShaping(true);
    void shapeMainBot(state, language)
      .then(
        (bot) => {
          setShaped(bot);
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
      .then(async (bot) => {
        setShaping(false);
        void queryClient.invalidateQueries({ queryKey: orpc.setup.key() });
        // Without a model the Bot cannot answer yet; the server starts only a new company's setup.
        if (state.model === "missing") return;
        await client.setup
          .begin({ language })
          .catch(() => toast.error(t("onboarding.done.setupFailed", { name: bot.name })));
      });
  }, [state, t, language, queryClient]);

  const bot = shaped ?? state?.main;
  if (!bot || shaping) return <SetupWait setup={setup} />;
  return (
    <DoneScene
      bot={bot}
      onStart={() =>
        void navigate({ to: "/bots/$botId", params: { botId: bot.id }, replace: true })
      }
    />
  );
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
