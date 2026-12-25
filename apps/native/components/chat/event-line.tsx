import type { StepEvent } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import {
  AlarmClock,
  Bot,
  GraduationCap,
  KeyRound,
  ListChecks,
  ListTodo,
  ListTree,
  type LucideIcon,
  Monitor,
  Network,
  NotebookPen,
  Scale,
  ScanQrCode,
  ScrollText,
  Send,
  SlidersHorizontal,
  Sparkles,
  Target,
  UsersRound,
  Wallet,
} from "lucide-react-native";
import { useContext } from "react";
import { View } from "react-native";

import { EscalationCard } from "@/components/company/decisions";
import { ReviewCard } from "@/components/company/review-card";
import { TakeoverCard } from "@/components/company/takeover-card";
import { go } from "@/lib/go";

import { OfferCard } from "./offer-card";
import { PageButton } from "./page-card";
import { SnapshotsContext } from "./restore";
import { ScanCard } from "./scan-card";
import { SecretCard } from "./secret-card";

const ICONS: Record<StepEvent["event"], LucideIcon> = {
  routine: AlarmClock,
  task: ListTodo,
  plan: ListTree,
  setup: Sparkles,
  escalation: Scale,
  draft: Send,
  takeover: Monitor,
  review: ListChecks,
  secret: KeyRound,
  scan: ScanQrCode,
  settings: SlidersHorizontal,
  share: UsersRound,
  goal: Target,
  bot: Bot,
  policy: ScrollText,
  rule: NotebookPen,
  budget: Wallet,
  organization: Network,
  lesson: GraduationCap,
};

/**
 * A routine the Bot set up, a task it opened, the Bot it became when made by chat, or what it
 * changed through a Novogent action (opening the page that shows it), as one quiet line in the
 * reply where it happened; a decision it brought to a person, options it asked them to review, its
 * request to have its computer taken over, its request for a secret or for a code to scan, or the
 * settings it offers, is a card to answer.
 */
export function EventLine({ event, botId }: { event: StepEvent; botId: string }) {
  const { t } = useTranslation();
  // The chat a request for a secret or a scan was made in names it to the server; a group has none.
  const chat = useContext(SnapshotsContext);
  if (event.call && chat) {
    const request = { botId: chat.botId, topic: chat.topic, callId: event.call };
    if (event.event === "secret") return <SecretCard {...request} />;
    if (event.event === "scan") return <ScanCard {...request} />;
    if (event.event === "settings") return <OfferCard {...request} />;
  }
  if (event.decision) {
    const decision = { decisionId: event.decision, title: event.title };
    if (event.event === "escalation" || event.event === "draft")
      return <EscalationCard {...decision} />;
    if (event.event === "review") return <ReviewCard {...decision} />;
    if (event.event === "takeover") return <TakeoverCard {...decision} />;
  }
  const said =
    event.event === "setup"
      ? event.title
        ? t("chat.events.setupNamed", { name: event.title })
        : t("chat.events.setup")
      : event.event === "escalation" || event.event === "draft"
        ? t("company.decisions.detailTitle")
        : event.event === "takeover" ||
            event.event === "review" ||
            event.event === "secret" ||
            event.event === "scan" ||
            event.event === "settings" ||
            event.event === "share"
          ? t(`steps.${event.event}.done`)
          : t(`chat.events.${event.event}`);
  return (
    <View
      testID={`event-${event.event}`}
      className="min-h-11 flex-row flex-wrap items-center gap-3 rounded-xl bg-fill-1 px-2 py-1.5"
    >
      <View className="size-8 items-center justify-center rounded-md bg-accent-soft">
        <Icon icon={ICONS[event.event]} size={16} />
      </View>
      <Text size="subhead" className="min-w-32 flex-1">
        <Text size="subhead" strong>
          {said}
        </Text>
        {event.title && event.event !== "setup" ? (
          <Text size="subhead" tone="ink-2">{` · ${event.title}`}</Text>
        ) : null}
      </Text>
      {event.page ? (
        <PageButton page={event.page}>{t("chat.pages.open")}</PageButton>
      ) : event.event === "routine" ? (
        <Button size="sm" onPress={() => go(`/bots/${botId}/routines`)}>
          {t("chat.events.seeRoutines")}
        </Button>
      ) : event.event === "setup" ? (
        <Button size="sm" onPress={() => go(`/bots/${botId}/about`)}>
          {t("chat.events.seePage")}
        </Button>
      ) : null}
    </View>
  );
}
