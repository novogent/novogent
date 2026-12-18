import type { Bot } from "@novogent/api/schemas/bots";
import type { SetupState } from "@novogent/api/schemas/setup";
import { isFresh, mainBotDraft, newBotInput } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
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
  const { t, i18n } = useTranslation();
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
    const language = (i18n.resolvedLanguage ?? i18n.language).split("-")[0] ?? "";
    void shapeMainBot(state, t("templates.main.role"))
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
  }, [state, t, i18n, queryClient]);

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

async function shapeMainBot(state: SetupState, role: string): Promise<Bot> {
  const saved = await client.botAdmin.update({
    botId: state.main.id,
    ...newBotInput(mainBotDraft(role)),
  });
  return saved.bot;
}
