import type { Bot, BotDetails } from "@novogent/api/schemas/bots";
import { toolKind, useBotChat } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Skeleton, SkeletonGroup } from "@novogent/ui/components/skeleton";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import { useId, useMemo, useState, type Ref } from "react";

import { BotFace } from "@/components/bot-face";
import { ActionsRow } from "@/components/actions/actions-row";
import { BotDetailsSection } from "@/components/bot-page/details";
import { BotHero } from "@/components/bot-page/hero";
import { LookSection, SaveBar, useBotEdit } from "@/components/bot-page/look-section";
import { ManageSection } from "@/components/bot-page/manage-section";
import { BackButton } from "@/components/back-button";
import { PageBar } from "@/components/bot-page/page-bar";
import { BotTiles } from "@/components/bot-page/tiles";
import { CompanyToolsNotice } from "@/components/company/tools-notice";
import { usePageScroll } from "@/components/bot-page/use-page-scroll";
import { WeekCard } from "@/components/bot-page/week-card";
import { ModelSheet } from "@/components/model/model-sheet";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/bots/$botId/about")({
  component: BotPageScreen,
});

/**
 * A Bot's page, the one place for everything about it: who it is, the way back to its one chat,
 * what else it can do (each feature's tile), its week, its look and personality edited in place,
 * its technical details and what is done with the Bot as a whole.
 */
function BotPageScreen() {
  const { botId } = Route.useParams();
  const { t } = useTranslation();
  const details = useQuery({
    ...orpc.botAdmin.get.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    retry: (count, error) =>
      !(error instanceof ORPCError && error.code === "NOT_FOUND") && count < 2,
  });
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const takenNames = useMemo(() => (bots.data ?? []).map((bot) => bot.name), [bots.data]);

  if (details.isError) {
    const gone = details.error instanceof ORPCError && details.error.code === "NOT_FOUND";
    return (
      <main className="flex min-h-pane flex-col items-center justify-center gap-3 bg-bg px-5 text-center">
        <BotFace botId={botId} size={64} state="offline" />
        <h1 role="alert" className="text-title text-balance">
          {gone ? t("botPage.notFound") : t("botPage.loadError")}
        </h1>
        {gone ? <p className="text-subhead text-ink-2">{t("botPage.notFoundBody")}</p> : null}
        {gone ? (
          <Link to="/" className={cn(buttonVariants(), "mt-2")}>
            {t("botPage.allBots")}
          </Link>
        ) : (
          <Button name="retry" onClick={() => void details.refetch()} className="mt-2">
            {t("common.retry")}
          </Button>
        )}
      </main>
    );
  }

  if (!details.data) {
    return (
      <main className="min-h-pane bg-bg">
        <SkeletonGroup
          label={t("common.loading")}
          className="mx-auto flex max-w-160 flex-col items-center pt-24"
        >
          <span aria-hidden className="block size-26 rounded-face bg-fill-2" />
          <Skeleton className="mt-5 h-6 w-40" />
          <Skeleton className="mt-2 h-4 w-56 bg-fill-1" />
        </SkeletonGroup>
      </main>
    );
  }

  // Keyed, so an unsaved edit of one Bot never shows on the next Bot the route opens.
  return <LoadedBotPage key={botId} details={details.data} takenNames={takenNames} />;
}

/** The page once the Bot is read; its look and personality are edited here and saved from the foot. */
function LoadedBotPage({
  details,
  takenNames,
}: {
  details: BotDetails;
  takenNames: readonly string[];
}) {
  const { t } = useTranslation();
  const bot = details.bot;
  const botId = bot.id;
  const hue = hueForBot(bot);
  const [picking, setPicking] = useState(false);
  const { title, scrolled, under } = usePageScroll<HTMLHeadingElement>();
  const edit = useBotEdit(details);
  const formId = useId();
  const others = useMemo(
    () => takenNames.filter((name) => name !== bot.name),
    [takenNames, bot.name],
  );
  return (
    <div className="relative min-h-pane bg-bg">
      <PageBar
        title={bot.name}
        scrolled={scrolled}
        under={under}
        leading={<BackButton fallback={{ to: "/bots/$botId", params: { botId } }} />}
      />

      <main className="relative mx-auto w-full max-w-160 pt-2 pb-[max(40px,env(safe-area-inset-bottom))] min-[900px]:pt-8">
        <LiveHero bot={bot} hue={hue} titleRef={title} onModel={() => setPicking(true)} />

        <div className="mt-7 space-y-8 px-5">
          <div className="flex justify-center">
            <Link
              to="/bots/$botId"
              params={{ botId }}
              className={cn(
                buttonVariants({ variant: "primary", size: "lg" }),
                "sm:w-auto sm:min-w-64",
              )}
            >
              <MessageCircle className="size-4.5" strokeWidth={2} aria-hidden />
              {t("botPage.chat")}
            </Link>
          </div>

          <BotTiles bot={bot} />
          <CompanyToolsNotice botId={bot.id} name={bot.name} />

          <WeekCard botId={botId} name={bot.name} />
          <ActionsRow botId={botId} name={bot.name} />

          <LookSection edit={edit} formId={formId} botId={botId} takenNames={others} />
          <BotDetailsSection details={details} />
          <ManageSection bot={bot} takenNames={takenNames} />
        </div>
        <SaveBar edit={edit} formId={formId} />
      </main>

      <ModelSheet
        open={picking}
        onOpenChange={setPicking}
        bot={{ id: bot.id, name: bot.name, hue }}
      />
    </div>
  );
}

/** The hero with the Bot's live state from its Bot Chat and the model it uses now. */
function LiveHero({
  bot,
  hue,
  titleRef,
  onModel,
}: {
  bot: Bot;
  hue: number;
  titleRef: Ref<HTMLHeadingElement>;
  onModel: () => void;
}) {
  const { t } = useTranslation();
  const chat = useBotChat({ client, botId: bot.id, pageSize: 1 });
  const step = chat.turn
    ? Object.values(chat.turn.steps).findLast((each) => each.status === "running")
    : undefined;
  const kind = step ? toolKind(step.tool) : null;
  // The roster's live words, so the Bot says the same thing on both screens.
  const activity = kind ? t(`roster.doing.${kind}`) : step?.label;
  const options = useQuery({
    ...orpc.models.options.queryOptions({ input: { botId: bot.id } }),
    meta: { ownErrorState: true },
    retry: 1,
  });
  return (
    <BotHero
      bot={bot}
      hue={hue}
      // The reducer keeps "done" until the next turn; on this page a settled Bot is idle again.
      state={chat.state === "done" ? "idle" : chat.state}
      activity={activity}
      model={options.data?.current?.model ?? bot.model}
      modelPending={options.isPending}
      titleRef={titleRef}
      onModel={onModel}
    />
  );
}
