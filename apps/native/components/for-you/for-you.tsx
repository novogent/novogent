import type { DecisionView } from "@novogent/api/schemas/company";
import type { BlockedCard } from "@novogent/api/schemas/hub";
import type { ShownRequest } from "@novogent/core";
import {
  type Answered,
  answeredKey,
  ASK_KINDS,
  type AskKind,
  DECISION,
  type OnAskAnswered as OnAnswered,
  useAnsweredToday,
  useAnsweredWords,
  useBudgetWarning,
  useDecision,
  useWaitWords,
  type WaitingEntry,
  type Waits,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { FilterPills } from "@novogent/ui-native/components/filter-pills";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useFocusEffect } from "expo-router";
import { CircleAlert, Info, KanbanSquare } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { BackHandler, View } from "react-native";

import { RequestCard, RequestFace, useRequestAnswer } from "@/components/access/request-card";
import { BotFace } from "@/components/bot-face";
import { AskBody, askHeading, askLabel, Buttons, useTakeBack } from "@/components/chat/ask-card";
import { CardAnswer } from "@/components/company/blocked-card";
import { useMoney } from "@/components/company/budget";
import {
  DecisionDetail,
  DecisionFace,
  DecisionLoaded,
  DetailCard,
  DetailHeading,
  DetailPlate,
  PlateTitle,
  RowChevron,
  RowText,
  useDecisionWords,
  WaitingDot,
} from "@/components/company/decisions";
import { useBotOf } from "@/components/connections/bot-subpage";
import { useMessagingWords } from "@/components/messaging/parts";
import { useWaitingAsk } from "@/components/roster/waiting";
import { useRosterWords } from "@/components/roster/words";
import { useShell } from "@/components/shell/shell-context";
import { TAB_ROOM } from "@/components/shell/tab-bar";
import { SecurityUpdateNotice } from "@/components/update/security";
import { go } from "@/lib/go";
import { useSession } from "@/lib/session";

import { useWaitItems } from "./use-for-you";

type Filter = "all" | AskKind;

/** What the address opens: one of the list's items, or a decision answered today by its id. */
type Opened = Waits | { type: "decision"; key: string; id: string; view?: DecisionView };

type Open = (key: string | undefined) => void;

/**
 * For you (the phone's second tab, and a rail page on an iPad): everything only the person can
 * settle, newest first under the count of what is still theirs, then what they answered today.
 * On an iPad the list stands beside the open item and filters by what each asks (approval, a
 * question, permission); on a phone each item opens over the list with Back to it.
 * `open` names the open item: `decision:<id>`, `ask:<bot>:<ask>`, `card:<id>` or
 * `request:<bot>:<platform>:<id>`; `onOpen` puts another in the address.
 * A warning follows while the company's spending nears its budget; when nothing waits the Bots
 * look back happy.
 */
export function ForYouScreen({ open, onOpen }: { open?: string; onOpen: Open }) {
  const { t } = useTranslation();
  const { person } = useSession();
  const { roster, wide } = useShell();
  const { decisions, board, count, asks, items } = useWaitItems();
  const [filter, setFilter] = useState<Filter>("all");
  const busy = decisions.isPending || roster.status === "loading";

  // An ask answered here stays in the list as answered, so today's answers leave it out.
  const kept = new Set(asks.entries.flatMap((entry) => entry.done?.answer ?? []));
  const answered = useAnsweredToday(person.id, kept);

  const counts = Object.fromEntries(
    ASK_KINDS.map((kind) => [kind, items.filter((each) => each.open && each.kind === kind).length]),
  ) as Record<AskKind, number>;
  // A filter whose kind has gone shows everything again; a phone shows no filters at all.
  const shown: Filter = wide && filter !== "all" && counts[filter] > 0 ? filter : "all";
  const listed = shown === "all" ? items : items.filter((each) => each.kind === shown);

  const named: Opened | undefined = !open
    ? undefined
    : (items.find((each) => each.key === open) ??
      (open.startsWith(DECISION)
        ? {
            type: "decision",
            key: open,
            id: open.slice(DECISION.length),
            view: answered.flatMap((each) =>
              each.kind === "decision" && `${DECISION}${each.view.id}` === open ? [each.view] : [],
            )[0],
          }
        : undefined));
  const first = wide && !named ? (listed.find((each) => each.open) ?? listed[0]) : undefined;
  // The address names the item shown first, so it stays open once answered.
  const firstKey = first?.key;
  useEffect(() => {
    if (firstKey) onOpen(firstKey);
  }, [firstKey, onOpen]);

  if (!wide && named)
    return (
      <PhoneOpened
        key={named.key}
        item={named}
        onAnswered={asks.answered}
        onClose={() => onOpen(undefined)}
      />
    );

  const target = named ?? first;
  const nothing = items.length === 0 && answered.length === 0;
  const lists = (
    <Lists
      items={listed}
      answered={answered}
      current={wide ? target?.key : undefined}
      onOpen={onOpen}
    />
  );
  return (
    <Page
      title={t("shell.forYou.title")}
      intro={count > 0 ? t("shell.forYou.count", { count }) : undefined}
      full={wide}
      below={wide ? 0 : TAB_ROOM}
      lead={
        wide && items.length > 0 ? (
          <FilterPills
            label={t("roster.filter.label")}
            value={shown}
            onChange={setFilter}
            options={[
              {
                value: "all" as const,
                label: t("roster.filter.all"),
                count: items.filter((each) => each.open).length,
              },
              ...ASK_KINDS.filter((kind) => counts[kind] > 0).map((kind) => ({
                value: kind,
                label: t(`roster.tag.${kind}`),
                count: counts[kind],
              })),
            ]}
          />
        ) : undefined
      }
    >
      <SecurityUpdateNotice />
      {decisions.isError ? (
        <LoadError
          message={t("company.hub.waitingError")}
          onRetry={() => void decisions.refetch()}
        />
      ) : null}
      {board.data && !board.data.boardRead ? (
        <Notice icon={Info}>{t("company.hub.boardUnread")}</Notice>
      ) : null}
      {busy && items.length === 0 ? (
        <ListSkeleton rows={3} />
      ) : nothing ? (
        decisions.isError ? null : (
          <NothingWaits />
        )
      ) : wide ? (
        <View className="flex-row items-start gap-4">
          <View className="flex-2 gap-3">
            {lists}
            <BudgetWarning />
          </View>
          <View className="flex-3">
            {target ? (
              <OpenItem key={target.key} item={target} titled onAnswered={asks.answered} />
            ) : (
              <NothingWaits />
            )}
          </View>
        </View>
      ) : (
        lists
      )}
      {nothing || !wide ? <BudgetWarning /> : null}
    </Page>
  );
}

/**
 * What waits in one card (with what was answered here in its place), or the Bots looking back
 * happy when nothing does, then what the person answered today in another.
 */
function Lists({
  items,
  answered,
  current,
  onOpen,
}: {
  items: Waits[];
  answered: Answered[];
  current: string | undefined;
  onOpen: Open;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-4.5">
      {items.length === 0 ? (
        <NothingWaits />
      ) : (
        <ListGroup
          title={t("shell.forYou.waiting")}
          aside={String(items.filter((each) => each.open).length)}
        >
          {items.map((item) => (
            <WaitRow key={item.key} item={item} current={item.key === current} onOpen={onOpen} />
          ))}
        </ListGroup>
      )}
      {answered.length > 0 ? (
        <ListGroup title={t("shell.forYou.answered.title")} aside={String(answered.length)}>
          {answered.map((each) => (
            <AnsweredRow key={answeredKey(each)} each={each} current={current} onOpen={onOpen} />
          ))}
        </ListGroup>
      ) : null}
    </View>
  );
}

const ROW = "min-h-17 flex-row items-center gap-3 px-3.5 py-2";

/**
 * One item waiting for the person: its face with the waiting dot while it is still theirs, its
 * title, and a line with who brought it, what it asks and when; it opens the item.
 */
function WaitRow({ item, current, onOpen }: { item: Waits; current: boolean; onOpen: Open }) {
  const { t } = useTranslation();
  const words = useWaitWords(useDecisionWords(), useMessagingWords().person);
  const { title, amount, line } = words(item);
  return (
    <Pressable
      testID={`waits-${item.type}`}
      accessibilityState={{ selected: current }}
      accessibilityLabel={[title, amount, item.open ? t("botState.waiting") : null, line]
        .filter(Boolean)
        .join(", ")}
      onPress={() => onOpen(item.key)}
      className={`${ROW} ${current ? "bg-fill-1" : ""}`}
    >
      <WaitFace item={item} />
      <RowText title={title} amount={amount} line={line} />
      <RowChevron />
    </Pressable>
  );
}

/**
 * One answer the person gave today: a decision opens; a Bot's ask is a line with Undo while the
 * answer allows it.
 */
function AnsweredRow({
  each,
  current,
  onOpen,
}: {
  each: Answered;
  current: string | undefined;
  onOpen: Open;
}) {
  const { t } = useTranslation();
  const words = useAnsweredWords(useDecisionWords())(each);
  const takeBack = useTakeBack();
  if (each.kind === "decision") {
    const { view } = each;
    const key = `${DECISION}${view.id}`;
    return (
      <Pressable
        testID={`answered-${view.id}`}
        accessibilityState={{ selected: current === key }}
        accessibilityLabel={`${words.title}, ${words.line}`}
        onPress={() => onOpen(key)}
        className={`${ROW} ${current === key ? "bg-fill-1" : ""}`}
      >
        <DecisionFace view={view} size={40} />
        <RowText {...words} />
        <RowChevron />
      </Pressable>
    );
  }
  const { answer } = each;
  return (
    <View testID={`answer-${answer.id}`} className={`${ROW} flex-wrap`}>
      <BotFace botId={answer.botId} size={40} state="idle" />
      <View accessible className="min-w-32 flex-1 flex-row">
        <RowText {...words} />
      </View>
      {answer.undo ? (
        <Button
          testID="take-back"
          size="sm"
          busy={takeBack.isPending && takeBack.variables === answer.id}
          disabled={takeBack.isPending}
          onPress={() => takeBack.mutate(answer.id)}
        >
          {t("asks.done.undo")}
        </Button>
      ) : null}
    </View>
  );
}

/** A blocked card's face while no Bot has it. */
function CardFace({ size }: { size: 32 | 40 }) {
  return (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center rounded-full bg-fill-1"
    >
      <Icon icon={KanbanSquare} size={size / 2} tone="ink-2" />
    </View>
  );
}

/**
 * A waiting item's face: the decision's, or the asking Bot's with the platform's badge for a
 * person asking to message it, and the waiting dot while the item is still the person's.
 */
function WaitFace({ item }: { item: Waits }) {
  if (item.type === "decision")
    return <DecisionFace view={item.view} size={40} waiting={item.open} />;
  const state = item.open ? "waiting" : "done";
  return (
    <View>
      {item.type === "request" ? (
        <RequestFace request={item.request} size={40} />
      ) : item.type === "ask" ? (
        <BotFace
          botId={item.entry.card.bot.id}
          hue={hueForBot(item.entry.card.bot)}
          size={40}
          state={state}
        />
      ) : item.card.botId ? (
        <BotFace botId={item.card.botId} size={40} state={state} />
      ) : (
        <CardFace size={40} />
      )}
      {item.open ? <WaitingDot /> : null}
    </View>
  );
}

/**
 * The open item: a decision as the Decisions page draws it, a Bot's ask, a blocked card or a
 * person's request under the ink plate with its answers. `titled` leaves the title to the page on
 * a phone.
 */
function OpenItem({
  item,
  titled,
  onAnswered,
}: {
  item: Opened;
  titled: boolean;
  onAnswered: OnAnswered;
}) {
  if (item.type === "decision")
    return (
      <OpenDecision id={"id" in item ? item.id : item.view.id} view={item.view} titled={titled} />
    );
  if (item.type === "ask")
    return <OpenAsk entry={item.entry} titled={titled} onAnswered={onAnswered} />;
  if (item.type === "card") return <OpenCard card={item.card} titled={titled} />;
  return <OpenRequest request={item.request} titled={titled} />;
}

/**
 * A card a Bot blocked on a person, under the plate: the Bot, what kind of help it needs and since
 * when, the way to its page on the board, then what it needs in the Bot's words and the answer.
 */
function OpenCard({ card, titled }: { card: BlockedCard; titled: boolean }) {
  const { t } = useTranslation();
  const time = useRosterWords().time;
  const bot = useBotOf(card.botId ?? "");
  const known = card.botId ? { name: bot.name } : undefined;
  return (
    <DetailCard testID={`for-you-card-${card.id}`} label={card.title}>
      <DetailPlate
        face={
          card.botId ? (
            <BotFace botId={card.botId} hue={bot.hue} size={32} state="waiting" />
          ) : (
            <CardFace size={32} />
          )
        }
        by={known?.name ?? t("company.hub.card.nobody")}
        meta={[
          t(`company.hub.card.kind.${card.kind}`),
          card.since === null ? null : time(card.since, Date.now()),
        ]
          .filter(Boolean)
          .join(" · ")}
        pill={t("botState.waiting")}
        waiting
        chat={null}
      >
        {titled ? <PlateTitle>{card.title}</PlateTitle> : null}
      </DetailPlate>
      <View className="gap-2 px-3">
        <CardAnswer card={card} bot={known} />
        <Button
          testID="open-card"
          variant="quiet"
          onPress={() => go(`/board/${encodeURIComponent(card.id)}`)}
        >
          {t("shell.forYou.card.open")}
        </Button>
      </View>
    </DetailCard>
  );
}

function OpenDecision({
  id,
  view,
  titled,
}: {
  id: string;
  view: DecisionView | undefined;
  titled: boolean;
}) {
  const decision = useDecision(id, view);
  return (
    <DecisionLoaded decision={decision}>
      {(loaded) => <DecisionDetail view={loaded} titled={titled} />}
    </DecisionLoaded>
  );
}

/**
 * A Bot's ask under the plate: the Bot, where it sits and when it asked, the way to its chat and
 * what it asks, then the ask's own answers. Once answered here it closes to the answered card,
 * with Undo while the answer allows.
 */
function OpenAsk({
  entry,
  titled,
  onAnswered,
}: {
  entry: WaitingEntry;
  titled: boolean;
  onAnswered: OnAnswered;
}) {
  const { t } = useTranslation();
  const { card } = entry;
  const { asker, respond, answered } = useWaitingAsk(entry, onAnswered);
  if (answered) return answered;
  return (
    <DetailCard testID={`open-ask-${card.ask.kind}`} label={askLabel(card.ask, card.bot.name, t)}>
      <DetailPlate
        face={<BotFace botId={card.bot.id} hue={asker.hue} size={32} state="waiting" />}
        by={card.bot.name}
        meta={asker.meta}
        pill={t("botState.waiting")}
        waiting
        chat={card.bot.id}
      >
        {titled ? <PlateTitle>{askHeading(card.ask, card.bot.name, t)}</PlateTitle> : null}
      </DetailPlate>
      <View className="px-3">
        <AskBody ask={card.ask} botName={card.bot.name} onRespond={respond} />
      </View>
    </DetailCard>
  );
}

/**
 * A person asking to message a Bot, under the plate: who asks, on what and when, what Allow and
 * Not now do, and the two answers. Once allowed it closes to the receipt with Undo.
 */
function OpenRequest({ request, titled }: { request: ShownRequest; titled: boolean }) {
  const { t } = useTranslation();
  const { access } = useShell();
  const time = useRosterWords().time;
  const { person, values, busy, allow } = useRequestAnswer(request, access);
  if (request.allowed) return <RequestCard request={request} access={access} density="roomy" />;
  return (
    <DetailCard
      testID={`open-request-${request.requestId}`}
      label={t("messaging.request.label", values)}
    >
      <DetailPlate
        face={<RequestFace request={request} size={32} />}
        by={person}
        meta={[values.platform, time(request.at, Date.now())].join(" · ")}
        pill={t("botState.waiting")}
        waiting
        chat={null}
      >
        {titled ? <PlateTitle>{t("messaging.request.wants", values)}</PlateTitle> : null}
      </DetailPlate>
      <View className="gap-1.5 px-3">
        <DetailHeading>{t("shell.forYou.request.ifAllowed")}</DetailHeading>
        <Text size="subhead">{t("shell.forYou.request.body", values)}</Text>
        <Text size="footnote" tone="ink-2">
          {t("messaging.request.effect", values)}
        </Text>
        <Buttons>
          <Button testID="not-now" onPress={() => access.notNow(request)}>
            {t("messaging.request.notNow")}
          </Button>
          <Button testID="allow" variant="primary" busy={busy} onPress={() => void allow()}>
            {t("messaging.request.allow")}
          </Button>
        </Buttons>
      </View>
    </DetailCard>
  );
}

/** The open item over the phone's list, its title on the page and Back to the list. */
function PhoneOpened({
  item,
  onAnswered,
  onClose,
}: {
  item: Opened;
  onAnswered: OnAnswered;
  onClose: () => void;
}) {
  // Android's Back closes the item too, for it is no page of its own.
  useFocusEffect(
    useCallback(() => {
      const listening = BackHandler.addEventListener("hardwareBackPress", () => {
        onClose();
        return true;
      });
      return () => listening.remove();
    }, [onClose]),
  );
  if (item.type === "decision")
    return (
      <PhoneDecision
        id={"id" in item ? item.id : item.view.id}
        view={item.view}
        onClose={onClose}
      />
    );
  return <PhoneWait item={item} onAnswered={onAnswered} onClose={onClose} />;
}

function PhoneDecision({
  id,
  view,
  onClose,
}: {
  id: string;
  view: DecisionView | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const decision = useDecision(id, view);
  return (
    <Page
      title={decision.data ? words.title(decision.data) : t("company.decisions.detailTitle")}
      onBack={onClose}
      below={TAB_ROOM}
    >
      <DecisionLoaded decision={decision}>
        {(loaded) => <DecisionDetail view={loaded} titled={false} />}
      </DecisionLoaded>
    </Page>
  );
}

function PhoneWait({
  item,
  onAnswered,
  onClose,
}: {
  item: Extract<Waits, { type: "ask" | "card" | "request" }>;
  onAnswered: OnAnswered;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const messaging = useMessagingWords();
  const bot = useBotOf(item.type === "request" ? item.request.botId : "");
  const title =
    item.type === "ask"
      ? askHeading(item.entry.card.ask, item.entry.card.bot.name, t)
      : item.type === "card"
        ? item.card.title
        : t("shell.forYou.request.title", {
            person: messaging.person(item.request),
            name: bot.name,
          });
  return (
    <Page title={title} onBack={onClose} below={TAB_ROOM}>
      <OpenItem item={item} titled={false} onAnswered={onAnswered} />
    </Page>
  );
}

/** Nothing waits: three of the Bots, happy, and what will show here. */
function NothingWaits() {
  const { t } = useTranslation();
  const { roster } = useShell();
  const faces = roster.rows.slice(0, 3);
  return (
    <View testID="for-you-empty">
      <EmptyState
        title={t("shell.forYou.emptyTitle")}
        body={t("shell.forYou.emptyBody")}
        art={
          <View className="flex-row items-end">
            {faces.map((row, index) => (
              <BotFace
                key={row.id}
                botId={row.id}
                hue={hueForBot(row.bot)}
                size={index === (faces.length === 3 ? 1 : 0) ? 64 : 52}
                state="done"
              />
            ))}
          </View>
        }
      />
    </View>
  );
}

/**
 * The company's budget past its warning share, and the day it runs out at this month's rate so
 * far; nothing while it is under that share, has no budget, or is already stopped at the limit.
 */
function BudgetWarning() {
  const { t } = useTranslation();
  const warning = useBudgetWarning(useMoney());
  if (!warning) return null;
  return (
    <Notice
      tone="warning"
      icon={CircleAlert}
      action={
        <Button size="sm" onPress={() => go("/company/budget")}>
          {warning.canEdit ? t("shell.forYou.budget.change") : t("shell.forYou.budget.see")}
        </Button>
      }
    >
      {`${t("shell.forYou.budget.title")}\n${warning.line}`}
    </Notice>
  );
}
