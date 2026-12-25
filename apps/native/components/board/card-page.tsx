import { type CardEvent, cardStatusSchema, type CardView } from "@novogent/api/schemas/board";
import type { Bot } from "@novogent/api/schemas/bots";
import { cardMoves } from "@novogent/core";
import {
  errorCodeOf,
  heldBy,
  plannable,
  useAnswerCard,
  useAssignCard,
  useCard,
  useCommentCard,
  useEditCard,
  useHistoryLine,
  useMoveCard,
  useWaits,
  useWhen,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { Page } from "@novogent/ui-native/components/page";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Menu, Select } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import {
  Archive,
  ArrowRight,
  ChevronDown,
  Clock,
  Infinity as GoalIcon,
  Maximize2,
  PencilLine,
  TriangleAlert,
  X,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BotFace } from "@/components/bot-face";
import { useBotOptions } from "@/components/bot-options";
import { PersonMark } from "@/components/marks";
import { Folded } from "@/components/settings/server-parts";
import { back, backTo, go } from "@/lib/go";

import { AddCardWait, CardFiles, Plan } from "./card-plan";
import { useBoardBots } from "./live";
import { BlockSheet, useMoveActions } from "./moves";
import { CardFace, StatusChip, StatusMark } from "./parts";

/** A small heading and its block, the card's one section style. */
function Block({ title, id, children }: { title: string; id: string; children: ReactNode }) {
  return (
    <View testID={id} className="gap-2">
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** A block of the card's own words: what to do, what came of it. */
function Words({ children }: { children: string }) {
  return (
    <View className="rounded-2xl bg-elevated px-4 py-3">
      <Text size="subhead" selectable>
        {children}
      </Text>
    </View>
  );
}

/** Where the card stands and whether its Bot keeps going until done, as chips. */
function Standing({ card }: { card: CardView }) {
  const { t } = useTranslation();
  return (
    <>
      <StatusChip status={card.status} surface="ground" />
      {card.goalMode ? (
        <View className="min-h-6 shrink flex-row items-center gap-1.5 rounded-full bg-elevated px-2.5 py-0.5">
          <Icon icon={GoalIcon} size={14} />
          <Text size="caption" strong className="shrink">
            {t("board.goalMode")}
          </Text>
        </View>
      ) : null}
    </>
  );
}

/** What happened to the card, newest first, in the board's words. */
function History({ events, bots }: { events: CardEvent[]; bots: Bot[] }) {
  const when = useWhen();
  const line = useHistoryLine(bots);
  return (
    <View className="gap-2.5 rounded-2xl bg-elevated px-4 py-3">
      {[...events].reverse().map((event) => (
        <View key={event.id} accessible className="flex-row items-baseline gap-3">
          <Text size="footnote" className="flex-1">
            {line(event)}
          </Text>
          <Text size="caption" tone="ink-3" className="tabular-nums">
            {when.stamp(event.at)}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The comments, oldest first, each by its Bot's face or the person's mark, and the box that adds one. */
function Comments({ card, bot, bots }: { card: CardView; bot: Bot | undefined; bots: Bot[] }) {
  const { t } = useTranslation();
  const when = useWhen();
  const [text, setText] = useState("");
  const { pending, send } = useCommentCard(card.id, () => setText(""));
  return (
    <View className="gap-2.5">
      {card.comments.length === 0 && !card.historyIncomplete ? (
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("board.card.noComments")}
        </Text>
      ) : null}
      {card.comments.map((comment) => {
        const by = bots.find((each) => each.id === comment.author);
        return (
          <View key={comment.id} className="flex-row items-start gap-2.5">
            {by ? (
              <BotFace botId={by.id} hue={hueForBot(by)} size={28} />
            ) : (
              <PersonMark name={comment.author} picture={null} size={28} />
            )}
            <View className="flex-1 gap-0.5 rounded-2xl rounded-ss-sm bg-elevated px-3.5 py-2.5">
              <View className="flex-row items-baseline justify-between gap-2">
                <Text size="caption" strong className="shrink">
                  {by?.name ?? comment.author}
                </Text>
                <Text size="caption" tone="ink-3" className="tabular-nums">
                  {when.stamp(comment.at)}
                </Text>
              </View>
              <Text size="footnote" selectable>
                {comment.text}
              </Text>
            </View>
          </View>
        );
      })}
      {card.transferTo ? null : (
        <View className="gap-2 rounded-2xl bg-elevated p-3">
          <Field
            testID="comment"
            label={t("board.card.commentLabel")}
            hint={
              bot
                ? t("board.card.commentHint", { bot: bot.name })
                : t("board.card.commentHintNobody")
            }
            value={text}
            onChangeText={setText}
            maxLength={4000}
            multiline
          />
          <View className="items-end">
            <Button
              testID="send-comment"
              variant="primary"
              disabled={!text.trim()}
              busy={pending}
              onPress={() => send(text.trim())}
            >
              {t("board.card.send")}
            </Button>
          </View>
        </View>
      )}
    </View>
  );
}

/** Renames a card or changes what it asks for. */
function EditSheet({ card, onClose }: { card: CardView; onClose: () => void }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(card.title);
  const [body, setBody] = useState(card.body);
  const { pending, save } = useEditCard(card.id, onClose);
  return (
    <Sheet
      open
      onClose={onClose}
      title={t("board.card.editTitle")}
      footer={
        <Button
          testID="save-card"
          variant="primary"
          size="lg"
          disabled={!title.trim()}
          busy={pending}
          onPress={() => save({ title: title.trim(), body: body.trim() })}
        >
          {t("board.card.save")}
        </Button>
      }
    >
      <View className="gap-5 px-5">
        <Field
          label={t("board.newCard.name")}
          value={title}
          onChangeText={setTitle}
          maxLength={200}
        />
        <Field
          label={t("board.newCard.details")}
          value={body}
          onChangeText={setBody}
          maxLength={10_000}
          multiline
        />
      </View>
    </Sheet>
  );
}

/**
 * Who does the card, where it moves, edit and archive, each answered by Hermes and undone from its
 * notice; an archived card comes back through the same moves.
 */
function Actions({ card, bots }: { card: CardView; bots: Bot[] }) {
  const { t } = useTranslation();
  const [moving, setMoving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const { move, pending } = useMoveCard();
  const assignment = useAssignCard(card, bots);
  const actions = useMoveActions();
  const busy = pending || assignment.pending;
  const bot = bots.find((each) => each.id === card.botId);
  const name = bot?.name ?? (card.botId ? t("board.unknownBot") : t("board.onNobody"));
  const botOptions = useBotOptions(bots);

  const destination = card.transferTo;
  if (destination) {
    const target = bots.find((each) => each.id === destination);
    return (
      <Notice
        tone="warning"
        icon={TriangleAlert}
        action={
          <Button
            testID="retry-assignment"
            variant="primary"
            size="sm"
            busy={busy}
            onPress={() => assignment.assign(destination)}
          >
            {t("common.retry")}
          </Button>
        }
      >
        {`${t("board.card.transferPending")}. ${t("board.card.transferTo", {
          bot: target?.name ?? t("board.unknownBot"),
        })}`}
      </Notice>
    );
  }

  return (
    <View className="gap-2">
      <Select
        label={t("board.card.giveTo")}
        value={card.botId ?? ""}
        options={[
          ...botOptions,
          ...(card.botId && !bot ? [{ value: card.botId, label: name }] : []),
          { value: "", label: t("board.newCard.nobody") },
        ]}
        onChange={(next) => {
          if (next !== (card.botId ?? "")) assignment.assign(next || null);
        }}
        trigger={(open) => (
          <Pressable
            testID="assign-card"
            accessibilityLabel={t("board.card.giveToNamed", { bot: name })}
            disabled={busy}
            onPress={open}
            className="min-h-13 flex-row items-center gap-2.5 rounded-full bg-elevated py-2 ps-3 pe-4 shadow-card"
          >
            <CardFace bot={bot} size={28} status={card.status} />
            <View className="flex-1">
              <Text size="subhead" strong>
                {name}
              </Text>
              {bot?.section ? (
                <Text size="caption" tone="ink-2">
                  {bot.section}
                </Text>
              ) : null}
            </View>
            <Icon icon={ChevronDown} size={16} tone="ink-2" />
          </Pressable>
        )}
      />
      <View className="flex-row flex-wrap items-center gap-2">
        {cardMoves(card.status).length > 0 ? (
          <Button
            testID="move-card"
            variant="primary"
            icon={ArrowRight}
            disabled={busy}
            onPress={() => setMoving(true)}
          >
            {t("board.card.moveTo")}
          </Button>
        ) : null}
        <View className="flex-1" />
        <IconButton
          testID="edit-card"
          icon={PencilLine}
          variant="raised"
          disabled={busy}
          label={t("board.card.edit")}
          onPress={() => setEditing(true)}
        />
        {card.status === "archived" ? null : (
          <IconButton
            testID="archive-card"
            icon={Archive}
            variant="raised"
            disabled={busy}
            label={t("board.card.archive")}
            onPress={() => move(card, "archived")}
          />
        )}
      </View>
      <Menu
        open={moving}
        onClose={() => setMoving(false)}
        title={t("board.card.moveTo")}
        actions={actions(
          card.status,
          (to) => (to === "blocked" ? setBlocking(true) : move(card, to)),
          false,
        )}
      />
      {editing ? <EditSheet card={card} onClose={() => setEditing(false)} /> : null}
      {blocking ? (
        <BlockSheet
          open
          title={card.title}
          onClose={() => setBlocking(false)}
          onBlock={(reason) => {
            setBlocking(false);
            move(card, "blocked", { reason });
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * A card waiting on a person: what it waits for, and the answer that settles it. The answer goes on
 * the card as a comment in the person's name and the card goes back to work. A failed card shows
 * what it failed on and is tried again, with a note or without.
 */
function Waiting({
  card,
  waiting: { stuck, reason },
  bot,
}: {
  card: CardView;
  waiting: NonNullable<CardView["waiting"]>;
  bot: Bot | undefined;
}) {
  const { t } = useTranslation();
  const [answering, setAnswering] = useState(false);
  const [text, setText] = useState("");
  const failed = stuck === "failed";
  const answer = useAnswerCard(card.id, bot);
  const value = text.trim();
  const words = t(failed ? "board.card.retry" : "board.card.reply");
  return (
    <View className="gap-3 rounded-2xl bg-warning-soft px-4 py-3">
      <View className="flex-row items-start gap-3">
        <Icon icon={TriangleAlert} tone="warning" />
        <View className="flex-1 gap-0.5">
          <Text size="subhead" strong>
            {t(`board.stuck.${stuck}`)}
          </Text>
          {reason && failed ? (
            <Folded label={t("settings.hermesUpdate.hermesSays")} text={reason} />
          ) : reason ? (
            <Text size="subhead" selectable>
              {reason}
            </Text>
          ) : null}
        </View>
      </View>
      {answering ? (
        <>
          <Field
            testID="card-answer"
            label={t("board.card.answerLabel")}
            hint={t(failed ? "board.card.retryHint" : "board.card.answerHint")}
            value={text}
            onChangeText={setText}
            maxLength={2000}
            multiline
            autoFocus
          />
          <View className="items-end">
            <Button
              testID="answer-card"
              variant="primary"
              disabled={!value && !failed}
              busy={answer.isPending}
              onPress={() =>
                answer.mutate(value, {
                  onSuccess: () => {
                    setAnswering(false);
                    setText("");
                  },
                })
              }
            >
              {t(failed ? "board.card.retry" : "board.card.send")}
            </Button>
          </View>
        </>
      ) : (
        <View className="ms-8 items-start">
          <Button testID="reply-card" variant="primary" onPress={() => setAnswering(true)}>
            {words}
          </Button>
        </View>
      )}
    </View>
  );
}

/**
 * The cards this one waits for, was split into or holds up, each with where it stands. What it
 * waits for is changed here; its parts are its Bot's.
 */
function Links({ card, onOpen }: { card: CardView; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const waits = useWaits(card);
  const relations = (["splitInto", "waitsOn", "waitedBy"] as const).filter(
    (relation) =>
      card.links.some((link) => link.relation === relation) ||
      (relation === "waitsOn" && waits.editable),
  );
  return relations.map((relation) => {
    const links = card.links.filter((link) => link.relation === relation);
    const done = links.filter((link) => link.status === "done").length;
    const own = relation === "waitsOn";
    return (
      <Block
        key={relation}
        id={`card-links-${relation}`}
        title={
          links.length === 0
            ? t(`board.card.${relation}`)
            : `${t(`board.card.${relation}`)} · ${done}/${links.length}`
        }
      >
        {links.length === 0 ? (
          <Text size="footnote" tone="ink-2" className="px-1">
            {t("board.waits.none")}
          </Text>
        ) : (
          <View className="rounded-2xl bg-elevated p-1">
            {links.map((link) => {
              const place = t(`board.columns.${link.status}`, { defaultValue: link.status });
              return (
                <View key={link.id} className="flex-row items-center">
                  <View className="flex-1">
                    <Pressable
                      testID={`link-${link.id}`}
                      accessibilityLabel={`${link.title}, ${place}`}
                      onPress={() => onOpen(link.id)}
                      className="min-h-12 flex-row items-center gap-2.5 rounded-xl px-3 py-2"
                    >
                      <View className="w-4 items-center">
                        <StatusMark
                          status={cardStatusSchema.safeParse(link.status).data ?? "todo"}
                        />
                      </View>
                      <Text size="footnote" className="flex-1">
                        {link.title}
                      </Text>
                      <Text size="caption" tone="ink-2">
                        {place}
                      </Text>
                    </Pressable>
                  </View>
                  {own && waits.editable ? (
                    <IconButton
                      testID={`remove-wait-${link.id}`}
                      icon={X}
                      disabled={waits.pending}
                      label={t("board.waits.remove", { title: link.title })}
                      onPress={() => waits.remove(link)}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
        {own ? <AddCardWait card={card} /> : null}
      </Block>
    );
  });
}

/**
 * Everything on a card under its title: who does it and the moves, what it waits for, what to do,
 * what came of it, the cards it waits on or was split into, its comments and its history.
 */
function CardBody({
  card,
  bots,
  onOpen,
}: {
  card: CardView;
  bots: Bot[];
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const bot = bots.find((each) => each.id === card.botId);
  const held = heldBy(card);
  const outcome = card.result ?? card.summary;
  return (
    <View className="gap-5">
      <Actions card={card} bots={bots} />
      {!card.transferTo && card.waiting ? (
        <Waiting card={card} waiting={card.waiting} bot={bot} />
      ) : null}
      {held ? <Notice icon={Clock}>{t(`board.events.held.${held}`)}</Notice> : null}
      <Block title={t("board.card.what")} id="card-what">
        <Words>{card.body || t("board.card.noDetails")}</Words>
      </Block>
      {outcome ? (
        <Block
          title={card.result ? t("board.card.result") : t("board.card.summary")}
          id="card-result"
        >
          <Words>{outcome}</Words>
        </Block>
      ) : null}
      <Block title={t("board.files.title")} id="card-files">
        <CardFiles card={card} bots={bots} />
      </Block>
      {plannable(card) ? (
        <Block title={t("board.priority.label")} id="card-plan">
          <Plan card={card} />
        </Block>
      ) : null}
      <Links card={card} onOpen={onOpen} />
      {card.historyIncomplete ? (
        <Notice tone="warning" icon={TriangleAlert}>
          {t("board.card.historyIncomplete")}
        </Notice>
      ) : null}
      <Block title={t("board.card.comments")} id="card-comments">
        <Comments card={card} bot={bot} bots={bots} />
      </Block>
      {card.history.length > 0 ? (
        <Block title={t("board.card.history")} id="card-history">
          <History events={card.history} bots={bots} />
        </Block>
      ) : null}
    </View>
  );
}

/** A card that could not be read: gone from the board, or out of reach for now. */
function Unread({
  card,
  leave,
  onLeave,
}: {
  card: ReturnType<typeof useCard>;
  leave: string;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const code = errorCodeOf(card.error);
  return code === "NOT_FOUND" ? (
    <EmptyState title={t("board.card.gone")} action={<Button onPress={onLeave}>{leave}</Button>} />
  ) : (
    <LoadError
      message={
        code === "SERVICE_UNAVAILABLE" ? t("board.card.unavailable") : t("board.card.loadError")
      }
      onRetry={() => void card.refetch()}
    />
  );
}

/**
 * One task beside the wide board, which stays in view as the board scrolls: where it stands, its
 * title and everything under it, with the card's own page a press away.
 */
export function CardPanel({
  id,
  onOpen,
  onClose,
}: {
  id: string;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const when = useWhen();
  const card = useCard(id);
  const { bots } = useBoardBots();
  const view = card.data;
  const time = view ? when.card(view) : null;
  return (
    <View
      testID="card-panel"
      style={{ paddingTop: insets.top }}
      className="w-100 border-s border-line bg-bg"
    >
      <View className="flex-row items-center gap-2 px-4 pt-2 pb-1">
        <View className="flex-1 flex-row flex-wrap items-center gap-2">
          {view ? <Standing card={view} /> : null}
        </View>
        <IconButton
          testID="open-card-page"
          icon={Maximize2}
          label={t("board.card.openPage")}
          onPress={() => go(`/board/${id}`)}
        />
        <IconButton
          testID="close-card"
          icon={X}
          variant="filled"
          label={t("board.card.close")}
          onPress={onClose}
        />
      </View>
      <KeyboardAwareScrollView
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: insets.bottom + 24,
        }}
      >
        {card.isPending ? (
          <ListSkeleton rows={3} />
        ) : view ? (
          <View className="gap-4">
            <View className="gap-1 px-1">
              <Text size="headline" accessibilityRole="header">
                {view.title}
              </Text>
              {time ? (
                <Text size="caption" tone="ink-2">
                  {time}
                </Text>
              ) : null}
            </View>
            <CardBody card={view} bots={bots} onOpen={onOpen} />
          </View>
        ) : (
          <Unread card={card} leave={t("board.card.close")} onLeave={onClose} />
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

/**
 * One task as its own page, where a phone opens a card and where the panel's full page leads: where
 * it stands, who is on it, what it asks for and everything under it. Hermes keeps every change in
 * the card's history; the page follows the board live.
 */
export function CardPage({ id }: { id: string }) {
  const { t } = useTranslation();
  const when = useWhen();
  const card = useCard(id);
  const { bots } = useBoardBots();
  const view = card.data;
  return (
    <Page
      title={view?.title ?? t("board.title")}
      intro={view ? (when.card(view) ?? undefined) : undefined}
      onBack={() => back("/board")}
    >
      {card.isPending ? (
        <ListSkeleton rows={3} />
      ) : view ? (
        <>
          <View className="flex-row flex-wrap items-center gap-2">
            <Standing card={view} />
          </View>
          <CardBody card={view} bots={bots} onOpen={(next) => go(`/board/${next}`)} />
        </>
      ) : (
        <Unread card={card} leave={t("board.card.back")} onLeave={() => backTo("/board")} />
      )}
    </Page>
  );
}
