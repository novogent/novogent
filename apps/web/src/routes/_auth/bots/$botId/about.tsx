import type { Bot, BotDetails } from "@novogent/api/schemas/bots";
import { useBotChatState, useBotEdit, useBotModel, useManagedBot } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Skeleton, SkeletonGroup } from "@novogent/ui/components/skeleton";
import { cn } from "@novogent/ui/lib/utils";
import { Link, createFileRoute } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import { useId, useMemo, useState, type ReactNode, type Ref } from "react";

import { BotFace } from "@/components/bot-face";
import { ActionsRow } from "@/components/actions/actions-row";
import { ChannelChatsRow } from "@/components/channel-chats/row";
import { FollowingRow } from "@/components/following/following-row";
import { MailRow } from "@/components/mail/mail-row";
import { MeetingsRow } from "@/components/meetings/row";
import { BotDetailsSection } from "@/components/bot-page/details";
import { FirstTime } from "@/components/bot-page/first-time";
import { BotHero } from "@/components/bot-page/hero";
import { InitiativeSection } from "@/components/bot-page/initiative";
import { LookSection, SaveBar } from "@/components/bot-page/look-section";
import { useBotRights } from "@/components/bot-page/rights";
import { ManageSection } from "@/components/bot-page/manage-section";
import { SettingsRow } from "@/components/bot-page/settings/row";
import { BackButton } from "@/components/back-button";
import { PageBar } from "@/components/bot-page/page-bar";
import { BotTiles } from "@/components/bot-page/tiles";
import { CompanyToolsNotice } from "@/components/company/tools-notice";
import { usePageScroll } from "@/components/bot-page/use-page-scroll";
import { WeekCard } from "@/components/bot-page/week-card";
import { ModelSheet } from "@/components/model/model-sheet";
import { AutonomyField } from "@/components/company/autonomy";
import { RulesRow } from "@/components/company/rules-row";
import { ListGroup } from "@/components/settings/list";

export const Route = createFileRoute("/_auth/bots/$botId/about")({
  component: BotPageScreen,
});

/**
 * A Bot's page, the one place for everything about it: who it is, the way back to its one chat,
 * what else it can do (each feature's tile), its week, its look and behaviour edited in place,
 * its technical details and what is done with the Bot as a whole. Whoever sees the Bot without
 * managing it gets who it is and what they may do with it.
 */
function BotPageScreen() {
  const { botId } = Route.useParams();
  const { row, may } = useBotRights(botId);
  // An open page whose right was just taken stays, so an unsaved edit is not lost with it.
  const [managed, setManaged] = useState<string | null>(null);
  if (may("manage") && managed !== botId) setManaged(botId);
  if (row && !may("manage") && managed !== botId)
    return (
      <PageFrame bot={row.bot}>
        <BotTiles bot={row.bot} />
        <FirstTime botId={botId} />
        <ListGroup>
          <FollowingRow botId={botId} name={row.bot.name} />
          <MailRow botId={botId} name={row.bot.name} />
          <MeetingsRow botId={botId} />
          <ChannelChatsRow botId={botId} />
        </ListGroup>
      </PageFrame>
    );
  return <ManagedBotPage botId={botId} />;
}

function ManagedBotPage({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { details, takenNames, gone } = useManagedBot(botId);
  const { row } = useBotRights(botId);

  if (details.isError) {
    return (
      <WaitingFrame
        botId={botId}
        className="flex flex-1 flex-col items-center justify-center gap-3 px-5 text-center"
      >
        <BotFace botId={botId} size={64} state="offline" />
        <h1 role="alert" className="font-heading text-title text-balance">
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
      </WaitingFrame>
    );
  }

  if (!details.data) {
    return (
      <WaitingFrame botId={botId}>
        <h1 className="sr-only">{row?.bot.name ?? t("common.loading")}</h1>
        <SkeletonGroup
          label={t("common.loading")}
          className="mx-auto flex max-w-160 flex-col items-center pt-11"
        >
          <span aria-hidden className="block size-26 rounded-face bg-fill-2" />
          <Skeleton className="mt-5 h-6 w-40" />
          <Skeleton className="mt-2 h-4 w-56 bg-fill-1" />
        </SkeletonGroup>
      </WaitingFrame>
    );
  }

  // Keyed, so an unsaved edit of one Bot never shows on the next Bot the route opens.
  return <LoadedBotPage key={botId} details={details.data} takenNames={takenNames} />;
}

/** The page before the Bot is read, or when it cannot be: the way back is there all the while. */
function WaitingFrame({
  botId,
  className,
  children,
}: {
  botId: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-pane flex-col bg-bg">
      <PageBar
        title=""
        scrolled={false}
        under={false}
        leading={<BackButton fallback={{ to: "/bots/$botId", params: { botId } }} />}
      />
      <main className={className}>{children}</main>
    </div>
  );
}

/** The page once the Bot is read; its look and behaviour are edited here and saved from the foot. */
function LoadedBotPage({
  details,
  takenNames,
}: {
  details: BotDetails;
  takenNames: readonly string[];
}) {
  const bot = details.bot;
  const botId = bot.id;
  const owner = useBotRights(botId).may("owner");
  const [picking, setPicking] = useState(false);
  const edit = useBotEdit(details);
  const formId = useId();
  const others = useMemo(
    () => takenNames.filter((name) => name !== bot.name),
    [takenNames, bot.name],
  );
  return (
    <>
      <PageFrame
        bot={bot}
        onModel={() => setPicking(true)}
        foot={<SaveBar edit={edit} formId={formId} />}
      >
        <BotTiles bot={bot} />
        <CompanyToolsNotice botId={bot.id} name={bot.name} />

        <WeekCard botId={botId} name={bot.name} />
        <FirstTime botId={botId} />
        <ListGroup>
          <FollowingRow botId={botId} name={bot.name} />
          <MailRow botId={botId} name={bot.name} />
          <MeetingsRow botId={botId} />
          <ChannelChatsRow botId={botId} />
          <RulesRow botId={botId} name={bot.name} />
          <ActionsRow botId={botId} name={bot.name} />
          {owner ? <SettingsRow botId={botId} name={bot.name} /> : null}
        </ListGroup>
        {owner ? (
          <div className="card p-4">
            <AutonomyField scope={{ botId, team: null }} />
          </div>
        ) : null}

        <InitiativeSection botId={botId} name={bot.name} />
        <LookSection edit={edit} formId={formId} botId={botId} takenNames={others} />
        <BotDetailsSection details={details} />
        {owner ? <ManageSection bot={bot} takenNames={takenNames} /> : null}
      </PageFrame>
      <ModelSheet
        open={picking}
        onOpenChange={setPicking}
        bot={{ id: bot.id, name: bot.name, hue: hueForBot(bot) }}
      />
    </>
  );
}

/** The page's bar, who the Bot is, the way to its chat for whoever has one, and what follows. */
function PageFrame({
  bot,
  onModel,
  foot,
  children,
}: {
  bot: Bot;
  onModel?: () => void;
  foot?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const botId = bot.id;
  const { title, scrolled, under } = usePageScroll<HTMLHeadingElement>();
  const talks = useBotRights(botId).may("message");
  const hero = { bot, hue: hueForBot(bot), titleRef: title, onModel };
  return (
    <div className="relative min-h-pane bg-bg">
      <PageBar
        title={bot.name}
        scrolled={scrolled}
        under={under}
        leading={<BackButton fallback={{ to: "/bots/$botId", params: { botId } }} />}
      />

      <main className="relative mx-auto w-full max-w-160 pt-2 pb-[max(40px,env(safe-area-inset-bottom))] min-[900px]:pt-8">
        {talks ? <LiveHero {...hero} /> : <RestingHero {...hero} />}

        <div className="mt-7 space-y-8 px-5">
          {talks ? (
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
          ) : null}
          {children}
        </div>
        {foot}
      </main>
    </div>
  );
}

interface HeroProps {
  bot: Bot;
  hue: number;
  titleRef: Ref<HTMLHeadingElement>;
  onModel?: (() => void) | undefined;
}

/** The hero for a person without the Bot's chat, whose live state is not theirs to follow. */
function RestingHero(props: HeroProps) {
  const model = useBotModel(props.bot, props.onModel !== undefined);
  return <BotHero {...props} {...model} state="idle" />;
}

/** The hero with the Bot's live state from its Bot Chat and the model it uses now. */
function LiveHero(props: HeroProps) {
  const model = useBotModel(props.bot, props.onModel !== undefined);
  return <BotHero {...props} {...model} {...useBotChatState(props.bot.id)} />;
}
