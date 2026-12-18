import {
  blankBotDraft,
  botIdFor,
  botDraftReady,
  newBotInput,
  botDraftFromTemplate,
  offeredTemplateById,
  type BotDraft,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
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
import { CreateButton, type CreatePhase } from "@/components/bot-editor/create-button";
import { startSearch } from "@/components/bot-editor/start-search";
import { EditorFields } from "@/components/bot-editor/editor-fields";
import { TemplateGrid } from "@/components/bot-editor/template-grid";
import { useImportBot } from "@/components/bot-editor/use-import-bot";
import { Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/bots/new")({
  validateSearch: startSearch,
  component: NewBotScreen,
});

/** The born face plays its moment before the chat opens. */
const CEREMONY_MS = 1000;

function NewBotScreen() {
  const { t } = useTranslation();
  const { start } = Route.useSearch();
  const navigate = useNavigate();
  const back = useHistoryBack();
  const queryClient = useQueryClient();
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const takenNames = useMemo(() => (bots.data ?? []).map((bot) => bot.name), [bots.data]);
  const takenIds = useMemo(() => (bots.data ?? []).map((bot) => bot.id), [bots.data]);
  const importer = useImportBot();
  const { title, scrolled, under } = usePageScroll<HTMLHeadingElement>();
  const formId = useId();

  const template = offeredTemplateById(start);
  const editing = start === "scratch" || template !== undefined;
  // A colour no Bot here wears yet, for a Bot started from scratch.
  const freeHue = useMemo(() => {
    const worn = new Set((bots.data ?? []).map((bot) => bot.hue));
    return BOT_HUES.find((hue) => !worn.has(hue)) ?? DEFAULT_BOT_HUE;
  }, [bots.data]);

  const [draft, setDraft] = useState<BotDraft>(() => blankBotDraft(freeHue));
  const [phase, setPhase] = useState<CreatePhase>("idle");
  const [failure, setFailure] = useState<"taken" | "failed" | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Each way into the editor starts from its own draft.
  const [openedFrom, setOpenedFrom] = useState<string | undefined>(undefined);
  if (editing && openedFrom !== start) {
    setOpenedFrom(start);
    setFailure(null);
    setDraft(
      template
        ? botDraftFromTemplate(template, t(`templates.${template.id}.role`), takenNames)
        : blankBotDraft(freeHue),
    );
  }

  const futureId = botIdFor(draft.name.trim() || "new", takenIds);
  const name = draft.name.trim();

  // A Bot made by chat names itself in its chat; until then it wears this name and a free colour.
  const [chatting, setChatting] = useState(false);
  const createByChat = async () => {
    if (chatting) return;
    setChatting(true);
    const first = t("botEditor.byChatName");
    try {
      const saved = await client.botAdmin.createByChat({
        id: botIdFor(first, takenIds),
        name: first,
        hue: freeHue,
      });
      void queryClient.invalidateQueries();
      void navigate({ to: "/bots/$botId", params: { botId: saved.bot.id }, replace: true });
    } catch {
      setChatting(false);
      toast.error(t("botEditor.byChatFailed"));
    }
  };

  const create = async () => {
    if (!botDraftReady(draft) || phase !== "idle") return;
    setFailure(null);
    setPhase("busy");
    try {
      const saved = await client.botAdmin.create({ ...newBotInput(draft), id: futureId });
      setPhase("born");
      navigator.vibrate?.(10);
      if (saved.look === "unavailable") {
        toast(t("botEditor.lookUnavailable", { name: saved.bot.name }));
      }
      void queryClient.invalidateQueries();
      timers.current.push(
        setTimeout(() => {
          void navigate({ to: "/bots/$botId", params: { botId: saved.bot.id }, replace: true });
        }, CEREMONY_MS),
      );
    } catch (error) {
      setPhase("idle");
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
              disabled={phase !== "idle"}
              icon={<ChevronLeft strokeWidth={2} aria-hidden />}
              className="ml-1 gap-0.5 ps-1 pe-3 disabled:opacity-0 [&_svg]:size-5.5"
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

        {editing ? (
          <>
            <EditorFields
              key={start}
              id={formId}
              draft={draft}
              onChange={setDraft}
              onSubmit={() => void create()}
              faceId={futureId}
              takenNames={takenNames}
              busy={phase === "busy"}
              celebrate={phase === "born"}
              entering
            />
            <div className="sticky bottom-0 z-10 mt-6 bg-[linear-gradient(to_top,var(--ng-bg)_calc(100%-24px),transparent)] pt-6 pb-4">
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
                phase={phase}
                disabled={!botDraftReady(draft)}
              />
            </div>
          </>
        ) : (
          <>
            <p className="mt-1 mb-6 text-subhead text-ink-2 text-pretty">{t("botEditor.intro")}</p>
            <TemplateGrid
              takenNames={takenNames}
              takenIds={takenIds}
              onChat={() => void createByChat()}
              chatting={chatting}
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
