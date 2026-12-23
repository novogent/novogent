import type { BotMakeStep, BotSaved } from "@novogent/api/schemas/bots";
import {
  blankBotDraft,
  profileNameFor,
  botDraftReady,
  draftAvatar,
  newBotInput,
  botDraftFromTemplate,
  type BotDraft,
} from "@novogent/core";
import { joinList, useLanguage, useTranslation } from "@novogent/i18n";
import { BOT_HUES, DEFAULT_BOT_HUE } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ORPCError } from "@orpc/client";
import { ChevronLeft } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { BackButton, useHistoryBack } from "@/components/back-button";
import { PageBar } from "@/components/bot-page/page-bar";
import { usePageScroll } from "@/components/bot-page/use-page-scroll";
import { ComesWith, EVERY_PART, type KeptParts } from "@/components/bot-editor/comes-with";
import { CreateButton } from "@/components/bot-editor/create-button";
import { startSearch } from "@/components/bot-editor/start-search";
import { EditorFields } from "@/components/bot-editor/editor-fields";
import { MakingBot, type MakingFace } from "@/components/bot-editor/making-bot";
import { TemplateGrid } from "@/components/bot-editor/template-grid";
import { useImportBot } from "@/components/bot-editor/use-import-bot";
import { useMaking } from "@/components/making";
import { HomeChoice, useHomeChoice, usePlacement } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/bots/new")({
  validateSearch: startSearch,
  component: NewBotScreen,
});

/** The born face plays its moment before the chat opens. */
const CEREMONY_MS = 1000;

function NewBotScreen() {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const { start } = Route.useSearch();
  const navigate = useNavigate();
  const back = useHistoryBack();
  const queryClient = useQueryClient();
  const { roster } = useShell();
  const [home, setHome] = useState("primary");
  const choice = useHomeChoice(home);
  const pending = usePlacement();
  const { takenProfiles } = choice;
  const takenNames = useMemo(() => roster.rows.map(({ bot }) => bot.name), [roster.rows]);
  const importer = useImportBot(choice);
  const { title, scrolled, under } = usePageScroll<HTMLHeadingElement>();
  const formId = useId();

  const catalog = useQuery({
    ...orpc.templates.catalog.queryOptions({ input: { language } }),
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
  const roles = catalog.data?.roles;
  const scratch = start === "scratch";
  // A `start` no ready-made Bot has (an old link) shows the grid once the list is in.
  const picked = scratch ? undefined : start;
  const offered = roles?.some((role) => role.id === picked) === true;
  const opened = useQuery({
    ...orpc.templates.role.queryOptions({ input: { id: picked ?? "", language } }),
    enabled: offered,
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
  const role = offered ? opened.data : undefined;
  const editing = scratch || (picked !== undefined && (offered || !roles));
  // A colour no Bot here wears yet, for a Bot started from scratch.
  const freeHue = useMemo(() => {
    const worn = new Set(roster.rows.map(({ bot }) => bot.hue));
    return BOT_HUES.find((hue) => !worn.has(hue)) ?? DEFAULT_BOT_HUE;
  }, [roster.rows]);

  const [draft, setDraft] = useState<BotDraft>(() => blankBotDraft(freeHue));
  const [kept, setKept] = useState<KeptParts>(EVERY_PART);
  const [failure, setFailure] = useState<"taken" | "failed" | null>(null);
  const { making, make } = useMaking<MakingFace, BotMakeStep, BotSaved>();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Each way into the editor starts from its own draft. A ready-made Bot's name is the first one
  // free here, so its draft waits for the Bots as well as for the role.
  const [openedFrom, setOpenedFrom] = useState<string | undefined>(undefined);
  const filled = choice.available && (scratch || role !== undefined);
  if (filled && openedFrom !== start) {
    setOpenedFrom(start);
    setFailure(null);
    setKept(EVERY_PART);
    setDraft(role ? botDraftFromTemplate(role, takenNames) : blankBotDraft(freeHue));
  }

  const futureProfile = profileNameFor(draft.name.trim() || "new", takenProfiles);
  const name = draft.name.trim();

  /** The new Bot's moment, then its chat. */
  const openMade = (saved: BotSaved) => {
    pending.clear();
    navigator.vibrate?.(10);
    void queryClient.invalidateQueries();
    timers.current.push(
      setTimeout(() => {
        void navigate({ to: "/bots/$botId", params: { botId: saved.bot.id }, replace: true });
      }, CEREMONY_MS),
    );
  };

  // A Bot made by chat names itself in its chat; until then it wears this name and a free colour.
  const createByChat = async () => {
    if (!choice.available || making || importer.busy) return;
    const label = t("botEditor.byChatName");
    const {
      profileName,
      name: first,
      hue,
    } = pending.take(`${home}:chat`, {
      name: label,
      hue: freeHue,
      profileName: profileNameFor(label, takenProfiles),
    });
    try {
      const saved = await make(
        { name: first, botId: profileName, hue, look: null, image: null },
        (signal) =>
          client.botAdmin.createByChat({ home, profileName, name: first, hue }, { signal }),
      );
      if (saved) openMade(saved);
    } catch (error) {
      pending.failed(error);
      void queryClient.invalidateQueries({ queryKey: orpc.bots.list.key() });
      toast.error(t("botEditor.byChatFailed"));
    }
  };

  const create = async () => {
    if (!choice.available || !botDraftReady(draft) || making || importer.busy) return;
    setFailure(null);
    const { profileName } = pending.take(JSON.stringify([home, start, name]), {
      name,
      hue: draft.hue,
      profileName: futureProfile,
    });
    try {
      const saved = await make(
        {
          name: name || t("botEditor.newTitle"),
          botId: profileName,
          hue: draft.hue,
          look: draftAvatar(draft.avatar, profileName),
          image: draft.image,
        },
        (signal) => {
          const input = { ...newBotInput(draft), home, profileName };
          if (!role) return client.botAdmin.create(input, { signal });
          const routines = role.routines.map(({ id }) => id).filter((id) => !kept.off.has(id));
          return client.templates.addBot(
            { ...input, template: role.id, language, routines, firstTask: kept.firstTask },
            { signal },
          );
        },
      );
      if (!saved) return;
      if (saved.missed) {
        const parts = joinList(saved.missed, i18n.language);
        toast.error(t("botEditor.missed", { name: saved.bot.name, parts }));
      }
      if (saved.look === "unavailable") {
        toast(t("botEditor.lookUnavailable", { name: saved.bot.name }));
      }
      openMade(saved);
    } catch (error) {
      void queryClient.invalidateQueries({ queryKey: orpc.bots.list.key() });
      pending.failed(error);
      setFailure(error instanceof ORPCError && error.code === "CONFLICT" ? "taken" : "failed");
    }
  };

  return (
    <div className="relative min-h-pane bg-bg transition-colors">
      <PageBar
        title={t("botEditor.newTitle")}
        scrolled={scrolled}
        under={under}
        leading={
          editing ? (
            <Button
              variant="accent"
              // The editor is pushed from the templates, so the step back to them is the history's.
              onClick={() =>
                back ? back() : void navigate({ to: "/bots/new", search: {}, replace: true })
              }
              disabled={making !== null}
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
        <h1 ref={title} className="pt-1 text-large text-balance">
          {t("botEditor.newTitle")}
        </h1>

        {!making ? (
          <HomeChoice
            id="bot-home"
            choice={choice}
            className="my-4"
            disabled={importer.busy}
            onChange={(next) => {
              setFailure(null);
              setHome(next);
            }}
          />
        ) : null}
        {making ? (
          <MakingBot making={making} />
        ) : !choice.available ? null : editing && !filled ? (
          <div className="pt-6">
            {catalog.isError || opened.isError ? (
              <LoadError
                message={t("botEditor.openFailed")}
                onRetry={() => void (catalog.isError ? catalog.refetch() : opened.refetch())}
              />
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
              onChange={setDraft}
              onSubmit={() => void create()}
              faceId={futureProfile}
              takenNames={takenNames}
              entering
            >
              {role ? <ComesWith role={role} kept={kept} onKept={setKept} /> : null}
            </EditorFields>
            <div className="sticky bottom-0 z-10 mt-6 bg-[linear-gradient(to_top,var(--ng-bg)_calc(100%-24px),transparent)] pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {failure ? (
                <Notice tone="danger" className="mb-3">
                  {failure === "taken"
                    ? t("botEditor.createTaken")
                    : t("botEditor.createFailed", { name: name || t("botEditor.newTitle") })}
                </Notice>
              ) : null}
              <CreateButton
                form={formId}
                name={draft.name}
                disabled={!botDraftReady(draft) || importer.busy}
              />
            </div>
          </>
        ) : (
          <>
            <p className="mt-1 mb-6 text-subhead text-ink-2 text-pretty">{t("botEditor.intro")}</p>
            <TemplateGrid
              roles={roles}
              failed={catalog.isError}
              onRetry={() => void catalog.refetch()}
              takenNames={takenNames}
              takenProfiles={takenProfiles}
              onChat={() => void createByChat()}
              onPick={(picked) => void navigate({ to: "/bots/new", search: { start: picked.id } })}
              onScratch={() => void navigate({ to: "/bots/new", search: { start: "scratch" } })}
              onImport={importer.pick}
              importing={importer.busy}
            />
            {importer.input}
          </>
        )}
      </main>
    </div>
  );
}
