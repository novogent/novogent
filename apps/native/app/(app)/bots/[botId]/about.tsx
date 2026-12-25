import type { Bot, BotDetails } from "@novogent/api/schemas/bots";
import { useBotChatState, useBotEdit, useBotModel, useManagedBot } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Card, ListGroup } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState } from "@novogent/ui-native/components/states";
import { useLocalSearchParams } from "expo-router";
import { MessageCircle } from "lucide-react-native";
import { type ReactNode, useMemo, useState } from "react";
import { View } from "react-native";

import { ActionsRow } from "@/components/actions/actions-row";
import { BotFace } from "@/components/bot-face";
import { BotDetailsSection } from "@/components/bot-page/details";
import { BotHero } from "@/components/bot-page/hero";
import { hasEdit, LookSection, SaveBar } from "@/components/bot-page/look-section";
import { ManageSection } from "@/components/bot-page/manage-section";
import { useBotRights } from "@/components/bot-page/rights";
import { SettingsRow } from "@/components/bot-page/settings/row";
import { BotTiles } from "@/components/bot-page/tiles";
import { WeekCard } from "@/components/bot-page/week-card";
import { AutonomyField } from "@/components/company/autonomy";
import { RulesRow } from "@/components/company/rules-row";
import { CompanyToolsNotice } from "@/components/company/tools-notice";
import { ModelSheet } from "@/components/model/model-sheet";
import { back, backTo } from "@/lib/go";

/**
 * A Bot's page, the one place for everything about it: who it is, the way back to its one chat,
 * what else it can do (each feature's tile), its week, its look and behaviour edited in place,
 * its technical details and what is done with the Bot as a whole. Whoever sees the Bot without
 * managing it gets who it is and what they may do with it.
 */
export default function BotPageRoute() {
  const { botId } = useLocalSearchParams<{ botId: string }>();
  const { row, may } = useBotRights(botId);
  // An open page whose right was just taken stays, so an unsaved edit is not lost with it.
  const [managed, setManaged] = useState<string | null>(null);
  if (may("manage") && managed !== botId) setManaged(botId);
  if (row && !may("manage") && managed !== botId)
    return (
      <PageFrame bot={row.bot}>
        <BotTiles bot={row.bot} />
      </PageFrame>
    );
  return <ManagedBotPage botId={botId} />;
}

function ManagedBotPage({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { details, takenNames, gone } = useManagedBot(botId);

  if (details.isError)
    return (
      <View className="flex-1 justify-center bg-bg px-5">
        <EmptyState
          art={<BotFace botId={botId} size={64} state="offline" />}
          title={t(gone ? "botPage.notFound" : "botPage.loadError")}
          body={gone ? t("botPage.notFoundBody") : undefined}
          action={
            gone ? (
              <Button onPress={() => backTo("/")}>{t("botPage.allBots")}</Button>
            ) : (
              <Button onPress={() => void details.refetch()}>{t("common.retry")}</Button>
            )
          }
        />
      </View>
    );

  if (!details.data)
    return (
      <View
        accessible
        accessibilityLabel={t("common.loading")}
        accessibilityState={{ busy: true }}
        className="flex-1 items-center bg-bg pt-32"
      >
        <View className="size-26 rounded-full bg-fill-2" />
        <View className="mt-5 h-6 w-40 rounded-full bg-fill-2" />
        <View className="mt-2 h-4 w-56 rounded-full bg-fill-1" />
      </View>
    );

  // Keyed, so an unsaved edit of one Bot never shows on the next Bot the route opens.
  return <LoadedBotPage key={botId} details={details.data} takenNames={takenNames} />;
}

/** The page once the Bot is read; its look and behaviour are edited here and saved from the foot. */
function LoadedBotPage({
  details,
  takenNames,
}: {
  details: BotDetails;
  takenNames: readonly string[];
}) {
  const { bot } = details;
  const owner = useBotRights(bot.id).may("owner");
  const [picking, setPicking] = useState(false);
  const edit = useBotEdit(details);
  const others = useMemo(
    () => takenNames.filter((name) => name !== bot.name),
    [takenNames, bot.name],
  );
  return (
    <>
      <PageFrame
        bot={bot}
        onModel={() => setPicking(true)}
        foot={hasEdit(edit) ? <SaveBar edit={edit} /> : undefined}
      >
        <BotTiles bot={bot} />
        <CompanyToolsNotice botId={bot.id} name={bot.name} />
        <WeekCard botId={bot.id} name={bot.name} />
        <ListGroup>
          <RulesRow botId={bot.id} name={bot.name} />
          <ActionsRow botId={bot.id} name={bot.name} />
          {owner ? <SettingsRow botId={bot.id} name={bot.name} /> : null}
        </ListGroup>
        {owner ? (
          <Card className="p-4">
            <AutonomyField scope={{ botId: bot.id, team: null }} />
          </Card>
        ) : null}
        <LookSection edit={edit} botId={bot.id} takenNames={others} />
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
  const talks = useBotRights(bot.id).may("message");
  const hero = { bot, hue: hueForBot(bot), onModel };
  return (
    <Page
      title={bot.name}
      hero={talks ? <LiveHero {...hero} /> : <RestingHero {...hero} />}
      onBack={() => back(`/bots/${bot.id}`)}
      footer={foot}
    >
      {talks ? (
        <Button
          testID="bot-chat"
          variant="primary"
          size="lg"
          icon={MessageCircle}
          onPress={() => backTo(`/bots/${bot.id}`)}
        >
          {t("botPage.chat")}
        </Button>
      ) : null}
      {children}
    </Page>
  );
}

interface HeroProps {
  bot: Bot;
  hue: number;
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
