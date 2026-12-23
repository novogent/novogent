import type { Bot } from "@novogent/api/schemas/bots";
import type { SetupState, WorkspacePurpose } from "@novogent/api/schemas/setup";
import {
  botDraftFromTemplate,
  editBotDraft,
  isFresh,
  newBotInput,
  type BotDraft,
} from "@novogent/core";
import { useLanguage, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { DoneScene } from "@/components/onboarding/done-scene";
import { SetupWait } from "@/components/onboarding/getting-ready";
import { NameStep } from "@/components/onboarding/name-step";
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
  const [name, setName] = useState<string>();
  const [shaped, setShaped] = useState<Bot | null>(null);
  const start = useMutation({
    mutationFn: (selected: WorkspacePurpose) => client.setup.begin({ language, purpose: selected }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.settings.key() }),
  });
  const { mutate: begin } = start;
  const shaping = useRef(false);
  const fresh = state !== undefined && isFresh(state);
  const role = useQuery({
    ...orpc.templates.role.queryOptions({ input: { id: "main", language } }),
    enabled: fresh && state.canSetUp,
  });
  const draft = useMemo(() => role.data && botDraftFromTemplate(role.data, []), [role.data]);
  // Without its role there is no look to give and no name to suggest: the save below says so.
  const naming = fresh && !shaped && name === undefined && !role.isLoadingError;
  const ask = fresh && state.model !== "missing" && purpose === undefined && !shaped;

  useEffect(() => {
    if (!state?.canSetUp || !fresh || naming || ask || shaping.current) return;
    shaping.current = true;
    void shapeMainBot(state, draft, name)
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
  }, [state, fresh, naming, ask, draft, name, purpose, begin, t, queryClient]);

  if (!state) return setup.data ? null : <SetupWait setup={setup} />;
  if (naming && draft) return <NameStep botId={state.main.id} draft={draft} onName={setName} />;
  if (naming) return <SetupWait setup={setup} />;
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

/** Gives the main Bot the owner's name for it, and the look and habits of its ready-made role. */
async function shapeMainBot(
  state: SetupState,
  draft: BotDraft | undefined,
  name: string | undefined,
): Promise<Bot> {
  if (!draft) throw new Error("the main Bot's role could not be read");
  const saved = await client.botAdmin.update({
    botId: state.main.id,
    ...newBotInput(name === undefined ? draft : editBotDraft(draft, { name })),
  });
  return saved.bot;
}
