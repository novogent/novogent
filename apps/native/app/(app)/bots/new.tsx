import { FROM_SCRATCH, useNewBot } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Page } from "@novogent/ui-native/components/page";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { NotificationFeedbackType, notificationAsync } from "expo-haptics";
import { useLocalSearchParams } from "expo-router";
import { TriangleAlert } from "lucide-react-native";
import { useState } from "react";

import { ComesWith } from "@/components/bot-editor/comes-with";
import { MakerGate } from "@/components/bot-page/rights";
import { CreateButton } from "@/components/bot-editor/create-button";
import { EditorFields } from "@/components/bot-editor/editor-fields";
import { MakingBot } from "@/components/bot-editor/making-bot";
import { TemplateGrid } from "@/components/bot-editor/template-grid";
import { useImportBot } from "@/components/bot-editor/use-import-bot";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";
import { back, go, swap } from "@/lib/go";

/** The longest `start` an address may name: a ready-made Bot's id, or "scratch". */
const START_MAX = 32;

/**
 * A new Bot. Without `start` the ways to make one show; with it, the editor of the ready-made or
 * blank Bot it names, which is a page of its own over them, so Back returns to the ways.
 */
export default function NewBotRoute() {
  return (
    <MakerGate>
      <NewBotScreen />
    </MakerGate>
  );
}

function NewBotScreen() {
  const params = useLocalSearchParams<{ start?: string; home?: string }>();
  const { t } = useTranslation();
  const start = params.start && params.start.length <= START_MAX ? params.start : undefined;
  const { roster } = useShell();
  const [home, setHome] = useState(params.home ?? "primary");
  const choice = useHomeChoice(home);
  const importer = useImportBot(choice);
  const making = useNewBot({
    roster,
    choice,
    start,
    busy: importer.busy,
    born: () => void notificationAsync(NotificationFeedbackType.Success).catch(() => {}),
    open: (botId) => swap(`/bots/${botId}`),
  });
  const { editing, filled, draft, role, takenNames, failure, catalog } = making;
  const edit = (id: string) =>
    go(`/bots/new?start=${encodeURIComponent(id)}&home=${encodeURIComponent(home)}`);
  const ready = editing && filled && choice.available && !making.making;

  return (
    <Page
      title={t("botEditor.newTitle")}
      intro={editing || making.making ? undefined : t("botEditor.intro")}
      // While the Bot is made there is nothing to go back to.
      onBack={making.making ? undefined : () => back(editing ? "/bots/new" : "/")}
      footer={
        ready || (failure && !making.making) ? (
          <>
            {failure ? (
              <Notice tone="danger" icon={TriangleAlert}>
                {failure}
              </Notice>
            ) : null}
            {ready ? (
              <CreateButton
                name={draft.name}
                disabled={!making.ready}
                onPress={() => void making.create()}
              />
            ) : null}
          </>
        ) : undefined
      }
    >
      {making.making ? (
        <MakingBot making={making.making} />
      ) : (
        <>
          {roster.owner || !choice.available ? (
            <HomeChoice
              id="bot-home"
              choice={choice}
              disabled={importer.busy}
              onChange={(next) => {
                making.clearFailure();
                setHome(next);
              }}
            />
          ) : null}
          {!choice.available ? null : editing && !filled ? (
            making.openFailed ? (
              <LoadError message={t("botEditor.openFailed")} onRetry={making.openAgain} />
            ) : (
              <ListSkeleton rows={4} />
            )
          ) : editing ? (
            <EditorFields
              key={start}
              draft={draft}
              onChange={making.setDraft}
              onSubmit={() => void making.create()}
              faceId={making.futureProfile}
              takenNames={takenNames}
            >
              {role ? <ComesWith role={role} kept={making.kept} onKept={making.setKept} /> : null}
            </EditorFields>
          ) : (
            <>
              {importer.input}
              <TemplateGrid
                roles={making.roles}
                failed={catalog.isError}
                onRetry={() => void catalog.refetch()}
                takenNames={takenNames}
                takenProfiles={choice.takenProfiles}
                onChat={() => void making.createByChat()}
                onPick={(picked) => edit(picked.id)}
                onScratch={() => edit(FROM_SCRATCH)}
                onImport={importer.pick}
                importing={importer.busy}
                owner={roster.owner}
              />
            </>
          )}
        </>
      )}
    </Page>
  );
}
