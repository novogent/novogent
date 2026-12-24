import type { BoardCard, BoardColumn } from "@novogent/api/schemas/board";
import type { CardMove } from "@novogent/core";
import {
  type CardAround,
  cardTarget,
  cardWith,
  phoneColumns,
  type ShownColumn,
  useBoardColumns,
  useBoardLive,
  useCardFacts,
  useMoveCard,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, MainAction } from "@novogent/ui-native/components/button";
import { FilterPills } from "@novogent/ui-native/components/filter-pills";
import { Icon } from "@novogent/ui-native/components/icon";
import { Page } from "@novogent/ui-native/components/page";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Menu } from "@novogent/ui-native/components/select";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Ellipsis, Plus, TriangleAlert } from "lucide-react-native";
import { useCallback, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";

import { useShell } from "@/components/shell/shell-context";
import { TAB_ROOM } from "@/components/shell/tab-bar";
import { useRoomy } from "@/lib/device";
import { go } from "@/lib/go";

import { CardPanel } from "./card-page";
import { BoardDrag, CardItem, useColumnDrop } from "./drag";
import { useBoardBots } from "./live";
import { BlockSheet, useMoveActions } from "./moves";
import { NewCardSheet } from "./new-card";
import {
  CardFace,
  CommentCount,
  GoalNote,
  PartsBar,
  PriorityMark,
  StatusChip,
  StatusMark,
} from "./parts";
import { useCardSearch } from "./search";
import { useWorkTitle, WorkSwitch } from "./work-switch";

/** What the board's address keeps, so Back and a shared link find the same view. */
export interface BoardSearch {
  /** The card open beside the board on a wide screen. */
  card?: string;
  /** The Bot whose cards the wide board shows. */
  bot?: string;
  /** The column a phone shows. */
  column?: BoardColumn;
}

/** What a pick or a drop does: waiting on a person asks for the reason first. */
type Pick = (card: BoardCard, to: CardMove) => void;

/** What a card shows and does, the same in a phone's column and in a lane. */
interface CardProps {
  around: CardAround;
  selected?: string | undefined;
  onOpen: (id: string) => void;
  onPick: Pick;
}

/**
 * A card in its column: its Bot and team, its title and what to know at a glance, then where it
 * stands. A press opens it; held, it drags to another column; its "…" button moves it too.
 */
function BoardCardItem({
  card,
  around,
  selected,
  onOpen,
  onPick,
  chip = false,
}: CardProps & { card: BoardCard; chip?: boolean }) {
  const { t } = useTranslation();
  const [menu, setMenu] = useState(false);
  const actions = useMoveActions();
  const { bot, name, reason, time } = useCardFacts(card, around);
  const chosen = selected === card.id;
  const said = [
    card.title,
    name,
    t(`board.columns.${card.status}`),
    reason,
    card.progress ? t("board.progress", card.progress) : null,
    card.priority === "high"
      ? t("board.priority.highOnCard")
      : card.priority === "low"
        ? t("board.priority.lowOnCard")
        : null,
    card.commentCount > 0 ? t("board.comments", { count: card.commentCount }) : null,
    time,
  ];
  return (
    <CardItem card={card}>
      <Pressable
        testID={`card-${card.id}`}
        accessibilityLabel={said.filter(Boolean).join(", ")}
        accessibilityState={{ selected: chosen }}
        onPress={() => onOpen(card.id)}
        className={`rounded-3xl border-2 bg-elevated px-4 py-3.5 shadow-card ${
          chosen ? "border-ink" : "border-transparent"
        }`}
      >
        <View className="flex-row items-center gap-2 pe-9">
          <CardFace bot={bot} size={28} status={card.status} />
          <Text size="footnote" numberOfLines={1} className="flex-1">
            <Text size="footnote" strong>
              {name}
            </Text>
            {bot?.section ? (
              <Text size="footnote" tone="ink-3">
                {` · ${bot.section}`}
              </Text>
            ) : null}
          </Text>
        </View>
        <Text strong numberOfLines={3} className="mt-2.5">
          {card.title}
        </Text>
        {reason ? (
          <View className="mt-2.5 flex-row items-start gap-2 rounded-lg bg-warning-soft px-3 py-2">
            <Icon icon={TriangleAlert} size={16} tone="warning" />
            <Text size="footnote" numberOfLines={3} className="flex-1">
              {reason}
            </Text>
          </View>
        ) : card.summary && card.status !== "todo" ? (
          <Text size="footnote" tone="ink-2" numberOfLines={2} className="mt-1">
            {card.summary}
          </Text>
        ) : null}
        {card.progress ? (
          <View className="mt-3 flex-row items-center gap-2">
            <PartsBar done={card.progress.done} total={card.progress.total} />
            <Text size="caption" tone="ink-2" className="tabular-nums">
              {t("board.progress", card.progress)}
            </Text>
          </View>
        ) : null}
        <View className="mt-3 flex-row flex-wrap items-center gap-x-2.5 gap-y-1.5">
          {chip ? <StatusChip status={card.status} /> : null}
          <PriorityMark card={card} />
          {card.goalMode ? <GoalNote /> : null}
          {card.commentCount > 0 ? <CommentCount count={card.commentCount} /> : null}
          {time ? (
            <Text size="caption" tone="ink-3" className="ms-auto tabular-nums">
              {time}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {card.transferTo ? null : (
        <View className="absolute end-2 top-2">
          <IconButton
            testID={`card-menu-${card.id}`}
            icon={Ellipsis}
            label={t("board.cardMenu", { title: card.title })}
            onPress={() => setMenu(true)}
          />
        </View>
      )}
      <Menu
        open={menu}
        onClose={() => setMenu(false)}
        title={card.title}
        actions={actions(card.status, (to) => onPick(card, to))}
      />
    </CardItem>
  );
}

/** The narrowest a lane gets before the row of lanes scrolls sideways. */
const LANE = 260;

/**
 * One column of the wide board: its mark, name and count, then its cards; an empty one is a slim
 * strip. While a card is held, a column Hermes would take it in is outlined and lights up under it.
 */
function Lane({ column, width, ...props }: CardProps & { column: ShownColumn; width: number }) {
  const { t } = useTranslation();
  const drop = useColumnDrop(column.status);
  const label = t(`board.columns.${column.status}`);
  const empty = column.cards.length === 0;
  return (
    <View
      ref={drop.ref}
      onLayout={drop.onLayout}
      collapsable={false}
      testID={`column-${column.status}`}
      style={{ width: empty ? EMPTY_LANE : width }}
      className={`gap-2 rounded-3xl border-2 p-2 ${
        drop.over
          ? "border-focus-ring bg-accent-soft"
          : drop.takes
            ? "border-line-strong bg-fill-1"
            : "border-transparent bg-fill-1"
      }`}
    >
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={
          empty ? t("board.laneEmpty", { column: label }) : `${label}, ${column.cards.length}`
        }
        className="min-h-9 flex-row items-center gap-2 px-2"
      >
        <StatusMark status={column.status} />
        <Text size="footnote" strong tone={empty ? "ink-3" : "ink-2"} className="flex-1">
          {label}
        </Text>
        <Text size="footnote" tone="ink-3" className="tabular-nums">
          {column.cards.length}
        </Text>
      </View>
      {column.cards.map((card) => (
        <BoardCardItem key={card.id} card={card} {...props} />
      ))}
    </View>
  );
}

/** An empty lane keeps room for its name. */
const EMPTY_LANE = 132;
const LANE_GAP = 12;

/**
 * The wide board: a pill for each Bot with cards, which narrows the columns to that Bot's, then the
 * columns side by side in Hermes's workflow order, sharing the width the empty ones leave.
 */
function WideBoard({
  columns,
  search,
  onSearch,
  ...props
}: CardProps & {
  columns: ShownColumn[];
  search: BoardSearch;
  onSearch: (next: Partial<BoardSearch>) => void;
}) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [room, setRoom] = useState(width);
  const { around } = props;
  const cards = columns.flatMap((column) => column.cards);
  const counts = new Map<string, number>();
  for (const card of cards) {
    const target = cardTarget(card);
    if (target) counts.set(target, (counts.get(target) ?? 0) + 1);
  }
  const chosen = search.bot;
  const ids = [...counts.keys()];
  if (chosen && !counts.has(chosen)) ids.push(chosen);
  const [gone] = ids.filter((id) => !around.bots.has(id));
  const options = [
    // A Bot ID is never empty, so "" is All.
    { value: "", label: t("board.all"), count: cards.length },
    ...ids.flatMap((id) => {
      const bot = around.bots.get(id);
      return bot ? [{ value: id, label: bot.name, count: counts.get(id) ?? 0 }] : [];
    }),
    ...(gone
      ? [
          {
            value: chosen && !around.bots.has(chosen) ? chosen : gone,
            label: t("board.unknownBot"),
            count: cards.filter((card) => cardWith(card, gone, around)).length,
          },
        ]
      : []),
  ];
  const shown = columns.map((column) => ({
    ...column,
    cards: chosen ? column.cards.filter((card) => cardWith(card, chosen, around)) : column.cards,
  }));
  const full = shown.filter((column) => column.cards.length > 0).length;
  const left = room - 32 - (shown.length - full) * EMPTY_LANE - (shown.length - 1) * LANE_GAP;
  const lane = Math.max(LANE, full > 0 ? left / full : LANE);
  return (
    <View className="gap-4" onLayout={(event) => setRoom(event.nativeEvent.layout.width)}>
      <View className="-mx-4">
        <FilterPills
          label={t("board.byBot")}
          value={chosen ?? ""}
          options={options}
          onChange={(next) => onSearch({ bot: next === "" ? undefined : next })}
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="-mx-4"
        contentContainerStyle={{ gap: LANE_GAP, paddingHorizontal: 16, alignItems: "flex-start" }}
      >
        {shown.map((column) => (
          <Lane
            key={column.status}
            column={column}
            width={lane}
            selected={search.card}
            {...props}
          />
        ))}
      </ScrollView>
    </View>
  );
}

/** The phone's board: one column at a time, picked from pills that name each one with its count. */
function PhoneBoard({
  columns,
  chosen,
  onSearch,
  ...props
}: CardProps & {
  columns: ShownColumn[];
  chosen: BoardColumn;
  onSearch: (next: Partial<BoardSearch>) => void;
}) {
  const { t } = useTranslation();
  const cards = columns.find((column) => column.status === chosen)?.cards ?? [];
  const options = columns
    .filter((column) => column.cards.length > 0 || column.status === chosen)
    .map((column) => ({
      value: column.status,
      label: t(`board.columns.${column.status}`),
      count: column.cards.length,
      ...(column.status === "running"
        ? { dot: "success" as const }
        : column.status === "blocked"
          ? { dot: "warning" as const }
          : {}),
    }));
  return (
    <View className="gap-3">
      <View className="-mx-4">
        <FilterPills
          label={t("board.byColumn")}
          value={chosen}
          options={options}
          onChange={(column) => onSearch({ column })}
          reset={false}
        />
      </View>
      <View testID={`column-${chosen}`} className="gap-2.5">
        {cards.length === 0 ? (
          <Text size="footnote" tone="ink-3" className="py-10 text-center">
            {t("board.columnEmpty")}
          </Text>
        ) : (
          cards.map((card) => <BoardCardItem key={card.id} card={card} chip {...props} />)
        )}
      </View>
    </View>
  );
}

/**
 * The company's board (ADR-024): Hermes's Kanban columns with every task, who is on it and where
 * it stands, kept live from Hermes's board events. An iPad shows the columns side by side under a
 * filter by Bot, and a large one opens a card beside them; a phone shows one column at a time under
 * the Work switch. A card moves by a held drag to another column or from its menu.
 */
export function BoardScreen({
  search,
  onSearch,
}: {
  search: BoardSearch;
  onSearch: (next: Partial<BoardSearch>) => void;
}) {
  const { t } = useTranslation();
  const { wide } = useShell();
  const roomy = useRoomy();
  const title = useWorkTitle(t("board.title"));
  const team = useBoardBots();
  const { board, unreachable, columns, cards, size, partial, around, intro } = useBoardColumns(
    team.bots,
  );
  const [adding, setAdding] = useState(false);
  const [blockingId, setBlockingId] = useState<string | null>(null);
  const { move } = useMoveCard();
  useBoardLive();
  const showActions = size > 0 || partial;
  const cardSearch = useCardSearch(!wide && size > 0);
  const phone = phoneColumns(columns, cardSearch.searched, around, search.column);

  const blocking = cards.find((card) => card.id === blockingId && !card.transferTo);
  const pick: Pick = (card, to) => {
    if (card.transferTo) return;
    if (to === "blocked") setBlockingId(card.id);
    else move(card, to);
  };
  const dropped = useCallback(
    (id: string, to: BoardColumn) => {
      const card = cards.find((each) => each.id === id);
      if (!card || card.transferTo || to === "running" || to === "review") return;
      if (to === "blocked") setBlockingId(card.id);
      else move(card, to);
    },
    [cards, move],
  );
  const open = (id: string) => {
    if (roomy) onSearch({ card: id === search.card ? undefined : id });
    else go(`/board/${id}`);
  };
  const add = () => setAdding(true);
  const shared: CardProps = { around, onOpen: open, onPick: pick };

  const page = (
    <Page
      title={title}
      intro={intro({ wide, bot: search.bot })}
      full={wide}
      lead={wide ? undefined : <WorkSwitch />}
      field={cardSearch.field}
      actions={
        wide ? undefined : (
          <>
            {cardSearch.search}
            {showActions ? (
              <IconButton
                testID="add-card"
                icon={Plus}
                variant="primary"
                label={t("board.add")}
                onPress={add}
              />
            ) : null}
          </>
        )
      }
      action={
        wide && showActions ? (
          <MainAction testID="add-card" icon={Plus} onPress={add}>
            {t("board.add")}
          </MainAction>
        ) : undefined
      }
      below={wide ? 0 : TAB_ROOM}
    >
      {partial ? (
        <Notice
          tone="warning"
          icon={TriangleAlert}
          action={
            <Button size="sm" onPress={() => void board.refetch()}>
              {t("common.retry")}
            </Button>
          }
        >
          {t("board.offline")}
        </Notice>
      ) : null}
      {board.isPending ? (
        <ListSkeleton rows={4} />
      ) : board.isError ? (
        <LoadError
          message={unreachable ? t("board.unreachable") : t("board.loadError")}
          onRetry={() => void board.refetch()}
        />
      ) : size === 0 && partial ? null : size === 0 ? (
        <EmptyState
          title={t("board.empty")}
          action={
            <Button testID="add-card" variant="primary" icon={Plus} onPress={add}>
              {t("board.add")}
            </Button>
          }
        />
      ) : (
        <>
          {team.isError ? (
            <Notice
              icon={TriangleAlert}
              action={
                <Button size="sm" onPress={() => void team.refetch()}>
                  {t("common.retry")}
                </Button>
              }
            >
              {t("board.botsMissing")}
            </Notice>
          ) : null}
          {wide ? (
            <WideBoard columns={columns} search={search} onSearch={onSearch} {...shared} />
          ) : phone.noMatch ? (
            <Text
              size="footnote"
              tone="ink-3"
              accessibilityLiveRegion="polite"
              className="py-10 text-center"
            >
              {t("board.search.noMatch", { query: cardSearch.searched })}
            </Text>
          ) : (
            <PhoneBoard columns={phone.found} chosen={phone.open} onSearch={onSearch} {...shared} />
          )}
        </>
      )}
    </Page>
  );

  return (
    <View className="flex-1 flex-row bg-bg">
      <View className="flex-1">
        <BoardDrag onMove={dropped} tray={!wide}>
          {page}
        </BoardDrag>
      </View>
      {roomy && search.card ? (
        <CardPanel
          key={search.card}
          id={search.card}
          onOpen={(card) => onSearch({ card })}
          onClose={() => onSearch({ card: undefined })}
        />
      ) : null}
      {adding ? (
        <NewCardSheet
          bots={team.bots}
          onClose={() => setAdding(false)}
          onAdded={(id) => {
            setAdding(false);
            if (roomy) onSearch({ card: id });
            else go(`/board/${id}`);
          }}
        />
      ) : null}
      {blocking ? (
        <BlockSheet
          key={blocking.id}
          open
          title={blocking.title}
          onClose={() => setBlockingId(null)}
          onBlock={(reason) => {
            move(blocking, "blocked", { reason });
            setBlockingId(null);
          }}
        />
      ) : null}
    </View>
  );
}
