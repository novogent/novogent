import { useNewBot } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useId, useState } from "react";

import { BackButton, useHistoryBack } from "@/components/back-button";
import { PageBar } from "@/components/bot-page/page-bar";
import { MakerGate } from "@/components/bot-page/rights";
import { usePageScroll } from "@/components/bot-page/use-page-scroll";
import { ComesWith } from "@/components/bot-editor/comes-with";
import { CreateButton } from "@/components/bot-editor/create-button";
import { startSearch } from "@/components/bot-editor/start-search";
import { EditorFields } from "@/components/bot-editor/editor-fields";
import { MakingBot } from "@/components/bot-editor/making-bot";
import { TemplateGrid } from "@/components/bot-editor/template-grid";
import { useImportBot } from "@/components/bot-editor/use-import-bot";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

export const Route = createFileRoute("/_auth/bots/new")({
  validateSearch: startSearch,
  component: NewBotRoute,
});

function NewBotRoute() {
  const { t } = useTranslation();
  return (
    <MakerGate title={t("botEditor.newTitle")}>
      <NewBotScreen />
    </MakerGate>
  );
}

function NewBotScreen() {
  const { t } = useTranslation();
  const { start } = Route.useSearch();
  const navigate = useNavigate();
  const back = useHistoryBack();
  const { roster } = useShell();
  const [home, setHome] = useState("primary");
  const choice = useHomeChoice(home);
  const importer = useImportBot(choice);
  const { title, scrolled, under } = usePageScroll<HTMLHeadingElement>();
  const formId = useId();
  const making = useNewBot({
    roster,
    choice,
    start,
    busy: importer.busy,
    born: () => navigator.vibrate?.(10),
    open: (botId) => void navigate({ to: "/bots/$botId", params: { botId }, replace: true }),
  });
  const { editing, filled, draft, role, takenNames, failure, catalog } = making;

  return (
    <div className="relative min-h-pane bg-bg transition-colors">
      <PageBar
        title={t("botEditor.newTitle")}
        scrolled={scrolled}
        under={under}
        narrow
        leading={
          editing ? (
            <Button
              variant="accent"
              // The editor is pushed from the templates, so the step back to them is the history's.
              onClick={() =>
                back ? back() : void navigate({ to: "/bots/new", search: {}, replace: true })
              }
              disabled={making.making !== null}
              icon={<ChevronLeft strokeWidth={2} aria-hidden />}
              className="ms-1 gap-0.5 ps-1 pe-3 disabled:opacity-0 [&_svg]:size-5.5"
            >
              {t("botEditor.backToTemplates")}
            </Button>
          ) : (
            <BackButton fallback={{ to: "/" }} />
          )
        }
      />

      <main className="relative mx-auto w-full max-w-140 px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
        <h1 ref={title} className="pt-1 font-heading text-large text-balance">
          {t("botEditor.newTitle")}
        </h1>

        {!making.making && (roster.owner || !choice.available) ? (
          <HomeChoice
            id="bot-home"
            choice={choice}
            className="my-4"
            disabled={importer.busy}
            onChange={(next) => {
              making.clearFailure();
              setHome(next);
            }}
          />
        ) : null}
        {making.making ? (
          <MakingBot making={making.making} />
        ) : !choice.available ? null : editing && !filled ? (
          <div className="pt-6">
            {making.openFailed ? (
              <LoadError message={t("botEditor.openFailed")} onRetry={making.openAgain} />
            ) : (
              <ListSkeleton rows={4} />
            )}
          </div>
        ) : editing ? (
          <>
            <EditorFields
              key={start}
              id={formId}
              draft={draft}
              onChange={making.setDraft}
              onSubmit={() => void making.create()}
              faceId={making.futureProfile}
              takenNames={takenNames}
              entering
            >
              {role ? <ComesWith role={role} kept={making.kept} onKept={making.setKept} /> : null}
            </EditorFields>
            <div className="sticky bottom-0 z-10 mt-6 bg-[linear-gradient(to_top,var(--ng-bg)_calc(100%-24px),transparent)] pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {failure ? (
                <Notice tone="danger" className="mb-3">
                  {failure}
                </Notice>
              ) : null}
              <CreateButton form={formId} name={draft.name} disabled={!making.ready} />
            </div>
          </>
        ) : (
          <>
            <p className="mt-1 mb-6 text-subhead text-ink-2 text-pretty">{t("botEditor.intro")}</p>
            <TemplateGrid
              roles={making.roles}
              failed={catalog.isError}
              onRetry={() => void catalog.refetch()}
              takenNames={takenNames}
              takenProfiles={choice.takenProfiles}
              onChat={() => void making.createByChat()}
              onPick={(picked) => void navigate({ to: "/bots/new", search: { start: picked.id } })}
              onScratch={() => void navigate({ to: "/bots/new", search: { start: "scratch" } })}
              onImport={importer.pick}
              importing={importer.busy}
              owner={roster.owner}
            />
            {importer.input}
          </>
        )}
      </main>
    </div>
  );
}
