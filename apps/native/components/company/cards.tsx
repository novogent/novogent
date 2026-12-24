import type { BotCard } from "@novogent/api/schemas/cards";
import { postponeChoices } from "@novogent/core";
import { HUB_CARD_FOLD, useHubCard, useHubCards, useNamesOfBots } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { DEFAULT_BOT_HUE, hueForBot } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Card } from "@novogent/ui-native/components/list";
import { Menu } from "@novogent/ui-native/components/select";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Check, Clock, ThumbsDown, ThumbsUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { Markdown } from "@/components/chat/markdown";
import { CompanyCardLink } from "@/components/company/card-link";
import { useShell } from "@/components/shell/shell-context";
import { go } from "@/lib/go";

/**
 * For you: the cards Bots raised (the morning brief, follow-ups and deadlines), each rated helpful
 * or not, postponed to a later time or marked done, with Undo for the last two. With
 * `hideWhenQuiet` it shows nothing while no card is there, as on a phone.
 */
export function HubCards({ hideWhenQuiet = false }: { hideWhenQuiet?: boolean }) {
  const { t } = useTranslation();
  const cards = useHubCards();
  const list = cards.data?.cards ?? [];
  if (hideWhenQuiet && cards.data && list.length === 0 && cards.data.later === 0) return null;

  return (
    <View testID="hub-cards" className="gap-3">
      <Text size="title" accessibilityRole="header" className="px-1">
        {t("company.cards.title")}
      </Text>
      {cards.isError ? (
        <LoadError message={t("company.cards.loadError")} onRetry={() => void cards.refetch()} />
      ) : cards.isPending ? (
        <ListSkeleton rows={2} />
      ) : list.length === 0 ? (
        <EmptyState title={t("company.cards.quiet")} />
      ) : (
        list.map((card) => <CardItem key={card.id} card={card} />)
      )}
      {cards.data && cards.data.later > 0 ? (
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("company.cards.later", { count: cards.data.later })}
        </Text>
      ) : null}
    </View>
  );
}

function CardItem({ card }: { card: BotCard }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const act = useHubCard(card);
  const { busy, due } = act;
  const [open, setOpen] = useState(false);
  const [postponing, setPostponing] = useState(false);
  const bot = roster.rows.find((row) => row.id === card.botId)?.bot;
  const author = useNamesOfBots(roster.rows)(card.botId);
  const long = card.body.length > HUB_CARD_FOLD;
  const rated = (rating: "helpful" | "not_helpful") => card.rating === rating;

  return (
    <Card className="gap-2 px-4 py-3">
      <View testID={`hub-card-${card.id}`} className="flex-row items-center gap-2">
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={author}
          onPress={() => go(`/bots/${card.botId}`)}
          className="min-h-11 shrink flex-row items-center gap-2"
        >
          <BotFace botId={card.botId} hue={bot ? hueForBot(bot) : DEFAULT_BOT_HUE} size={24} />
          <Text size="footnote" strong className="shrink">
            {author}
          </Text>
        </Pressable>
        <Text size="footnote" tone="ink-2" className="shrink">
          {`· ${t(`company.cards.kind.${card.kind}`)}`}
        </Text>
      </View>
      <View className="gap-0.5">
        <Text size="subhead" strong accessibilityRole="header">
          {card.title}
        </Text>
        {due ? (
          <Text
            size="footnote"
            strong
            tone={due.state === "overdue" ? "danger" : due.state === "soon" ? "ink" : "ink-2"}
            className="tabular-nums"
          >
            {due.text}
          </Text>
        ) : null}
      </View>
      {card.body ? (
        <View className={long && !open ? "max-h-36 overflow-hidden" : ""}>
          <Markdown text={card.body} />
        </View>
      ) : null}
      {long ? (
        <View className="-ms-3 items-start">
          <Button
            variant="quiet"
            size="sm"
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen((was) => !was)}
          >
            {open ? t("company.cards.less") : t("company.cards.more")}
          </Button>
        </View>
      ) : null}
      {card.taskId ? <CompanyCardLink cardId={card.taskId} /> : null}
      <View className="flex-row flex-wrap items-center gap-2 pt-1">
        <IconButton
          testID="card-helpful"
          icon={ThumbsUp}
          variant={rated("helpful") ? "primary" : "filled"}
          label={t("company.cards.helpful")}
          accessibilityState={{ selected: rated("helpful"), disabled: busy }}
          disabled={busy}
          onPress={() => act.rate("helpful")}
        />
        <IconButton
          testID="card-not-helpful"
          icon={ThumbsDown}
          variant={rated("not_helpful") ? "primary" : "filled"}
          label={t("company.cards.notHelpful")}
          accessibilityState={{ selected: rated("not_helpful"), disabled: busy }}
          disabled={busy}
          onPress={() => act.rate("not_helpful")}
        />
        <View className="flex-1" />
        <Button
          testID="card-postpone"
          icon={Clock}
          disabled={busy}
          onPress={() => setPostponing(true)}
        >
          {t("company.cards.putOff")}
        </Button>
        <Button
          testID="card-done"
          variant="primary"
          icon={Check}
          disabled={busy}
          onPress={act.done}
        >
          {t("company.cards.done")}
        </Button>
      </View>
      <Menu
        open={postponing}
        onClose={() => setPostponing(false)}
        title={t("company.cards.putOff")}
        actions={postponeChoices(Date.now()).map(({ choice }) => ({
          label: t(`company.cards.postpone.${choice}`),
          onPress: () => act.postpone(choice),
        }))}
      />
    </Card>
  );
}
