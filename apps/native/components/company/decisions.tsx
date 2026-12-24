import { FROM_NOW_ON, OWN_ANSWER, type DecisionView } from "@novogent/api/schemas/company";
import {
  allowsFromNowOn,
  answeredInOwnWords,
  decisionState,
  reversalOptions,
  sentUnasked,
  sentUnder,
} from "@novogent/core";
import {
  canReverse,
  type DecisionRead,
  heldAction,
  holdsAction,
  offeredOptions,
  ruleAsker,
  tellsBot,
  useAnswerDecision,
  useBrowse,
  useDecisionCard,
  useDecisionText,
  useOwnersOnly,
  useReverseDecision,
  useStandingChoice,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { FilterPills } from "@novogent/ui-native/components/filter-pills";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  type LucideIcon,
  MessageSquare,
  Monitor,
  PencilLine,
  Scale,
  Undo2,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, I18nManager, View } from "react-native";
import { ScopedTheme, useCSSVariable } from "uniwind";

import { BotFace } from "@/components/bot-face";
import { useBotRights } from "@/components/bot-page/rights";
import { Markdown } from "@/components/chat/markdown";
import { useBotSection } from "@/components/for-you/ask-card";
import { go, type Path } from "@/lib/go";
import { useSession } from "@/lib/session";

// The open decision draws these two kinds with their own cards, which read this file's words in
// turn; the cycle is safe because neither side touches the other while its module loads.
import { ReviewCard } from "./review-card";
import { RuleChangeText, useBotNames } from "./rule-change";
import { useRuleError } from "./rule-sheet";
import { TakeoverCard } from "./takeover-card";

/** Where a decision has its page. */
export const decisionPath = (id: string): Path => `/company/decisions/${encodeURIComponent(id)}`;

/** A decision's words in the person's language, for the person signed in. */
export function useDecisionWords() {
  const { person } = useSession();
  return useDecisionText({ botName: useBotNames(), me: person.id });
}

const KIND_ICON: Partial<Record<DecisionView["kind"], LucideIcon>> = {
  takeover: Monitor,
  review: ListChecks,
};
const kindIcon = (view: DecisionView | undefined): LucideIcon =>
  (view && KIND_ICON[view.kind]) ?? Scale;

/**
 * The face a decision shows: its Bot's, or a grey disc with the scale for one no Bot raised (a
 * change of the operating policy). `waiting` adds the `warning` dot at its corner.
 */
export function DecisionFace({
  view,
  size,
  waiting = false,
}: {
  view: DecisionView;
  size: 32 | 36 | 40;
  waiting?: boolean;
}) {
  return (
    <View style={{ width: size, height: size }}>
      {view.bot ? (
        <BotFace botId={view.bot} size={size} />
      ) : (
        <View className="size-full items-center justify-center rounded-full bg-fill-2">
          <Icon icon={kindIcon(view)} size={size / 2} tone="ink-2" />
        </View>
      )}
      {waiting ? <WaitingDot /> : null}
    </View>
  );
}

/** The `warning` dot at the corner of a face that waits for the person. */
export function WaitingDot() {
  return (
    <View className="absolute -end-0.5 -bottom-0.5 size-3.5 rounded-full border-2 border-elevated bg-warning" />
  );
}

/** Reverses a settled decision, naming its Bot as the roster does. */
const useReverse = (view: Parameters<typeof useReverseDecision>[0]) =>
  useReverseDecision(view, useBotNames());

/** A list row's words: the title with its money at the end, and the line under them. */
export function RowText({
  title,
  amount,
  line,
}: {
  title: string;
  amount?: string | null;
  line: string;
}) {
  return (
    <View className="flex-1 gap-0.5">
      <View className="flex-row flex-wrap items-baseline gap-x-2">
        <Text strong numberOfLines={2} className="shrink grow">
          {title}
        </Text>
        {amount ? <Text strong>{amount}</Text> : null}
      </View>
      <Text size="footnote" tone="ink-2" numberOfLines={2}>
        {line}
      </Text>
    </View>
  );
}

export function RowChevron() {
  return <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} tone="ink-3" />;
}

/**
 * One decision in the list: its Bot's face (with the waiting dot), its title and line, opening it.
 * `end` stands after them: the chevron, or the reversal of a Bot's own decision.
 */
function DecisionLink({
  view,
  current = false,
  end,
  onOpen,
}: {
  view: DecisionView;
  current?: boolean;
  end?: ReactNode;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const title = words.title(view);
  const { amount, line } = words.row(view);
  const waiting = view.status === "pending";
  return (
    <View className="min-w-48 flex-1">
      <Pressable
        testID={`decision-${view.id}`}
        accessibilityState={{ selected: current }}
        accessibilityLabel={[title, amount, waiting ? t("botState.waiting") : null, line]
          .filter(Boolean)
          .join(", ")}
        onPress={onOpen}
        className={`min-h-17 flex-row items-center gap-3 rounded-2xl px-3 py-2 ${
          current ? "bg-fill-1" : ""
        }`}
      >
        <DecisionFace view={view} size={40} waiting={waiting} />
        <RowText title={title} amount={amount} line={line} />
        {end}
      </Pressable>
    </View>
  );
}

/**
 * One decision in the phone's list. A Bot's own decision is reversed from the row itself, and says
 * so once it is.
 */
export function DecisionRow({ view }: { view: DecisionView }) {
  const { t } = useTranslation();
  const title = useDecisionWords().title(view);
  const reverse = useReverse(view);
  const own = view.kind === "decision";
  return (
    <View className="flex-row flex-wrap items-center">
      <DecisionLink
        view={view}
        end={own ? null : <RowChevron />}
        onOpen={() => go(decisionPath(view.id))}
      />
      {own && view.reversedBy ? (
        <View accessible className="flex-row items-center gap-1 pe-3">
          <Icon icon={Check} size={14} tone="success" />
          <Text size="caption" tone="ink-2">
            {t("company.decisions.pill.reversed")}
          </Text>
        </View>
      ) : own ? (
        <View className="pe-2.5">
          <Button
            testID={`reverse-row-${view.id}`}
            size="sm"
            accessibilityLabel={t("company.decisions.undoRow", { title })}
            busy={reverse.isPending}
            onPress={() => reverse.mutate({})}
          >
            {t("company.decisions.reverseBot")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

/** One decision in an iPad's list beside the open one, lit while its decision is open. */
export function DecisionPaneRow({
  view,
  current,
  onOpen,
}: {
  view: DecisionView;
  current: boolean;
  onOpen: () => void;
}) {
  return <DecisionLink view={view} current={current} onOpen={onOpen} />;
}

/** All, Waiting (with the `warning` dot) and Decided over the list, each with its count. */
export function DecisionFilters() {
  const { t } = useTranslation();
  const browse = useBrowse();
  return (
    <View className="-mx-4">
      <FilterPills
        label={t("company.decisions.filter.label")}
        value={browse.filter}
        onChange={browse.setFilter}
        options={[
          { value: "all", label: t("company.decisions.filter.all"), count: browse.counts.all },
          {
            value: "waiting",
            label: t("company.decisions.filter.waiting"),
            count: browse.counts.waiting,
            dot: "warning",
          },
          {
            value: "decided",
            label: t("company.decisions.filter.decided"),
            count: browse.counts.decided,
          },
        ]}
      />
    </View>
  );
}

/**
 * The precedent search: words every decision it keeps holds in its title, detail or note, as Bots
 * look for an earlier case before they bring one, with that hint under it.
 */
export function DecisionSearch({ autoFocus = false }: { autoFocus?: boolean }) {
  const { t } = useTranslation();
  const browse = useBrowse();
  return (
    <View className="gap-1">
      <SearchField
        testID="decision-search"
        label={t("company.decisions.search")}
        value={browse.typed}
        onChange={browse.setTyped}
        surface="ground"
        autoFocus={autoFocus}
      />
      <Text size="caption" tone="ink-2" className="px-3.5">
        {t("company.decisions.searchHint")}
      </Text>
    </View>
  );
}

/** The ink plate at the head of an open decision or a review, in the dark palette's words. */
export function Plate({ children }: { children: ReactNode }) {
  return (
    <ScopedTheme theme="dark">
      <View className="rounded-2xl bg-plate p-4">{children}</View>
    </ScopedTheme>
  );
}

/** Where something stands, on its plate: lime words while it waits. */
export function PlatePill({ waiting, children }: { waiting: boolean; children: string }) {
  return (
    <View
      className={`min-h-6 justify-center rounded-full px-2.5 ${
        waiting ? "bg-highlight/16" : "bg-fill-3"
      }`}
    >
      <Text size="caption" strong className={waiting ? "text-highlight" : ""}>
        {children}
      </Text>
    </View>
  );
}

/** The card an open item stands in: a decision, a Bot's ask, a request. */
export function DetailCard({
  label,
  testID,
  children,
}: {
  label: string;
  testID?: string;
  children: ReactNode;
}) {
  return (
    <View
      testID={testID}
      accessibilityLabel={label}
      className="gap-4.5 rounded-3xl bg-elevated p-2 pb-5 shadow-card"
    >
      {children}
    </View>
  );
}

/** A heading inside an open item. */
export function DetailHeading({ children }: { children: string }) {
  return (
    <Text strong accessibilityRole="header">
      {children}
    </Text>
  );
}

/** A decision's read while it loads, is gone or fails; `children` draws it once it is here. */
export function DecisionLoaded({
  decision,
  children,
}: {
  decision: DecisionRead;
  children: (view: DecisionView) => ReactNode;
}) {
  const { t } = useTranslation();
  if (decision.data) return children(decision.data);
  if (decision.loading) return <ListSkeleton rows={3} />;
  if (decision.gone) return <EmptyState title={t("company.decisions.notFound")} />;
  return <LoadError message={t("company.decisions.loadError")} onRetry={decision.retry} />;
}

/**
 * One open decision: the plate with its Bot and title, why it came, the answer while it waits or
 * the outcome once settled, its facts, and the reversal. A takeover or a review is its own card,
 * with the outcome under it once settled. `titled` leaves the title to the page on a phone.
 */
export function DecisionDetail({ view, titled = true }: { view: DecisionView; titled?: boolean }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const section = useBotSection(view.bot);
  const bot =
    view.kind === "rule"
      ? (ruleAsker(view, words.botName) ?? t("company.changes.someone"))
      : view.bot
        ? words.botName(view.bot)
        : "";
  const waiting = decisionState(view) === "waiting";
  const title = words.title(view);

  if (view.kind === "takeover" || view.kind === "review")
    return (
      <View className="gap-4">
        {view.kind === "takeover" ? (
          <TakeoverCard decisionId={view.id} title={view.title} initial={view} />
        ) : (
          <ReviewCard decisionId={view.id} title={view.title} initial={view} />
        )}
        {waiting ? null : (
          <DetailCard label={title}>
            <View className="gap-4.5 px-3 pt-2">
              <Outcome view={view} bot={bot} />
              <Facts view={view} />
            </View>
          </DetailCard>
        )}
      </View>
    );

  const reason =
    view.kind === "reversal" ? (answeredInOwnWords(view) ? null : view.note) : view.detail;
  const original = view.reverses;
  return (
    <DetailCard testID={`decision-open-${view.id}`} label={title}>
      <DetailPlate
        face={<DecisionFace view={view} size={32} />}
        by={words.by(view)}
        meta={[section, words.when(view.createdAt)].filter(Boolean).join(" · ")}
        pill={words.pill(view)}
        waiting={waiting}
        // A rule was asked for in its asker's own chat, which the person here cannot open.
        chat={view.kind === "rule" ? null : view.bot}
        topic={view.topic}
      >
        {titled ? <PlateTitle>{title}</PlateTitle> : null}
        <DecisionSum view={view} />
      </DetailPlate>
      <View className="gap-4.5 px-3">
        <RuleChangeText view={view} />
        {reason ? (
          <View className="gap-1.5">
            <DetailHeading>
              {view.kind === "reversal"
                ? t("company.decisions.whyReversed")
                : t("company.decisions.why")}
            </DetailHeading>
            {/* Bots write their reasons in Markdown, as they write in chat. */}
            <Markdown text={reason} />
          </View>
        ) : null}
        {/* What waiting costs and the work it holds up are read before the answer, not after it. */}
        {waiting ? null : <Outcome view={view} bot={bot} />}
        <Facts view={view} />
        {waiting ? <Answer view={view} bot={bot} /> : null}
        {canReverse(view) ? <Reverse view={view} bot={bot} /> : null}
        {original ? (
          <View className="items-start">
            <Button onPress={() => go(decisionPath(original))}>
              {t("company.decisions.seeOriginal")}
            </Button>
          </View>
        ) : null}
      </View>
    </DetailCard>
  );
}

/** Opens the conversation in which the Bot raised the decision. */
export function DecisionChat({ bot, topic }: { bot: string; topic?: string | null }) {
  const { t } = useTranslation();
  return (
    <Button
      testID="open-chat"
      size="sm"
      variant="quiet"
      icon={MessageSquare}
      onPress={() => go(`/bots/${bot}${topic ? `?topic=${encodeURIComponent(topic)}` : ""}`)}
    >
      {t("company.decisions.openChat")}
    </Button>
  );
}

/**
 * The ink plate at the head of an open item, a decision, a Bot's ask or a request: its face, who
 * brought it, where it sits and when, the pill saying where it stands (lime while it waits), then
 * its title and the way to the Bot's chat.
 */
export function DetailPlate({
  face,
  by,
  meta,
  pill,
  waiting,
  chat,
  topic,
  children,
}: {
  face: ReactNode;
  by: string;
  meta: string;
  pill: string;
  waiting: boolean;
  /** The Bot whose chat the plate opens; none for an item no Bot brought. */
  chat: string | null;
  topic?: string | null;
  children?: ReactNode;
}) {
  return (
    <Plate>
      <View className="flex-row flex-wrap items-center gap-2.5">
        {face}
        <View accessible className="min-w-32 flex-1">
          <Text size="subhead" strong>
            {by}
          </Text>
          <Text size="caption" tone="ink-2">
            {meta}
          </Text>
        </View>
        <PlatePill waiting={waiting}>{pill}</PlatePill>
      </View>
      {children}
      {chat ? (
        <View className="-ms-3 mt-2 -mb-1 items-start">
          <DecisionChat bot={chat} topic={topic} />
        </View>
      ) : null}
    </Plate>
  );
}

/** An open item's title on its plate, where the page above does not already carry it. */
export function PlateTitle({ children }: { children: string }) {
  return (
    <Text size="headline" accessibilityRole="header" className="mt-3.5">
      {children}
    </Text>
  );
}

/**
 * The money a decision spends or commits on its ink plate, in the figure size, with the few words
 * its Bot gave on what it covers; nothing when it named no money.
 */
export function DecisionSum({ view }: { view: DecisionView }) {
  const sum = useDecisionWords().amount(view);
  if (!sum) return null;
  return (
    <View accessible className="mt-2 flex-row flex-wrap items-baseline gap-x-2.5">
      <Text size="figure">{sum}</Text>
      {view.amount?.note ? (
        <Text size="footnote" tone="ink-2">
          {view.amount.note}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * One answer as a pill the width of its card, with a disc at its end; the recommended one is the
 * ink pill with the lime disc.
 */
export function AnswerPill({
  main,
  note,
  hint,
  busy = false,
  disabled = false,
  testID,
  onPress,
  children,
}: {
  main: boolean;
  /** A word beside the answer, such as that the Bot recommends it. */
  note?: string;
  hint?: string;
  busy?: boolean;
  disabled?: boolean;
  testID?: string;
  onPress: () => void;
  children: string;
}) {
  const spinner = String(useCSSVariable(main ? "--color-highlight-ink" : "--color-ink"));
  return (
    <Pressable
      testID={testID}
      accessibilityLabel={note ? `${children}, ${note}` : children}
      accessibilityHint={hint}
      accessibilityState={{ busy, disabled: disabled || busy }}
      disabled={disabled || busy}
      onPress={onPress}
      className={`min-h-13 flex-row items-center gap-2.5 rounded-3xl py-1.5 ps-4.5 pe-1.5 ${
        main ? "bg-accent" : "bg-fill-1"
      } ${disabled ? "opacity-50" : ""}`}
    >
      <View className="flex-1 flex-row flex-wrap items-baseline gap-x-2.5">
        <Text strong tone={main ? "accent-ink" : "ink"} className="shrink grow">
          {children}
        </Text>
        {note ? (
          <Text size="footnote" tone={main ? "accent-ink" : "ink-2"}>
            {note}
          </Text>
        ) : null}
      </View>
      <View
        className={`size-9 items-center justify-center rounded-full ${
          main ? "bg-highlight" : "bg-elevated"
        }`}
      >
        {busy ? (
          <ActivityIndicator size="small" color={spinner} />
        ) : (
          <Icon icon={ArrowUpRight} tone={main ? "highlight-ink" : "ink"} />
        )}
      </View>
    </Pressable>
  );
}

/** The answers the person here may give. */
function useOffered(view: Pick<DecisionView, "kind" | "bot" | "options"> | undefined) {
  const { may } = useBotRights(view?.bot ?? "");
  return offeredOptions(view, may("manage"));
}

function Small({ children, testID }: { children: string; testID?: string }) {
  return (
    <Text testID={testID} size="footnote" tone="ink-2" className="px-1">
      {children}
    </Text>
  );
}

function OwnersOnlyNote() {
  const { t } = useTranslation();
  return <Small testID="for-owner">{t("company.decisions.forOwner")}</Small>;
}

/** Opens the field for an answer in the person's own words, beside a decision's options. */
function WriteAnswer({ disabled, onOpen }: { disabled: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <Button testID="write-answer" disabled={disabled} icon={PencilLine} onPress={onOpen}>
      {t("company.decisions.own.write")}
    </Button>
  );
}

/**
 * An answer in the person's own words, in place of the options: the words are the answer, so no
 * option can be sent with them by mistake.
 */
function OwnAnswer({
  bot,
  busy,
  onSend,
  onCancel,
}: {
  bot: string;
  busy: boolean;
  onSend: (words: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [words, setWords] = useState("");
  const said = words.trim();
  return (
    <View className="gap-3">
      <Field
        testID="own-answer"
        label={t("company.decisions.own.label")}
        hint={t("company.decisions.own.hint", { bot })}
        value={words}
        onChangeText={setWords}
        autoFocus
        multiline
        maxLength={1000}
      />
      <View className="flex-row flex-wrap justify-end gap-2">
        <Button disabled={busy} onPress={onCancel}>
          {t("company.decisions.own.back")}
        </Button>
        <Button
          testID="send-answer"
          variant="primary"
          busy={busy}
          disabled={said === ""}
          onPress={() => onSend(said)}
        >
          {t("company.decisions.own.send")}
        </Button>
      </View>
    </View>
  );
}

/**
 * The answer while a decision waits: its options, the recommended one in the ink. An escalation
 * also takes the person's own words; the other kinds take a note that goes with the option.
 */
function Answer({ view, bot }: { view: DecisionView; bot: string }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const answer = useAnswer(view);
  const [note, setNote] = useState("");
  const [writing, setWriting] = useState(false);
  const ownersOnly = useOwnersOnly(view);
  const options = useOffered(view);
  // What follows from the answer, or from none by the deadline.
  const hint = <Small>{words.hint(view, bot)}</Small>;
  if (writing)
    return (
      <View className="gap-2">
        <DetailHeading>{t("company.decisions.answer")}</DetailHeading>
        <OwnAnswer
          bot={bot}
          busy={answer.isPending}
          onSend={(said) => answer.mutate({ choice: OWN_ANSWER, note: said })}
          onCancel={() => setWriting(false)}
        />
        {hint}
      </View>
    );
  const lasting =
    !ownersOnly && options.some((option) => option.id === FROM_NOW_ON)
      ? holdsAction(view)
        ? t("company.decisions.ownerAction.alwaysHint", { bot, action: heldAction(view) })
        : t("company.decisions.draft.alwaysHint", { bot, ways: words.ways(view) })
      : null;
  return (
    <View className="gap-2">
      <DetailHeading>{t("company.decisions.answer")}</DetailHeading>
      {view.kind === "escalation" || ownersOnly ? null : (
        <View className="pb-1.5">
          <Field
            testID="decision-note"
            label={t("company.decisions.note", { bot })}
            hint={t("company.decisions.noteHint")}
            value={note}
            onChangeText={setNote}
            maxLength={1000}
            autoComplete="off"
          />
        </View>
      )}
      {options.map((option) => {
        const recommended = option.id === view.recommendation;
        return (
          <AnswerPill
            key={option.id}
            testID={`option-${option.id}`}
            main={recommended}
            note={recommended ? t("company.decisions.recommended") : undefined}
            hint={option.id === FROM_NOW_ON ? (lasting ?? undefined) : undefined}
            disabled={answer.isPending || ownersOnly}
            onPress={() =>
              answer.mutate({
                choice: option.id,
                ...(note.trim() ? { note } : {}),
                // `DecisionDetail` prints the call or the message above these buttons.
                ...(option.id === FROM_NOW_ON || (holdsAction(view) && option.id === "allow")
                  ? { callShown: true as const }
                  : {}),
              })
            }
          >
            {words.option(view, option.id) ?? option.label}
          </AnswerPill>
        );
      })}
      {lasting ? <Small>{lasting}</Small> : null}
      {ownersOnly ? (
        <OwnersOnlyNote />
      ) : view.kind === "escalation" ? (
        <View className="items-start">
          <WriteAnswer disabled={answer.isPending} onOpen={() => setWriting(true)} />
        </View>
      ) : null}
      {hint}
    </View>
  );
}

/** What was decided, by whom and when, and whether the Bot has heard it. */
function Outcome({ view, bot }: { view: DecisionView; bot: string }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const closed = decisionState(view) === "closed";
  const under = sentUnder(view);
  const later = view.reversedBy;
  const own = answeredInOwnWords(view);
  return (
    <View testID="decision-outcome" className="gap-2.5">
      <DetailHeading>{t("company.decisions.outcome")}</DetailHeading>
      <View className="flex-row flex-wrap items-center gap-3 rounded-2xl bg-fill-1 px-3.5 py-3">
        <View className="size-9 items-center justify-center rounded-full bg-accent">
          <Icon icon={Check} tone="accent-ink" />
        </View>
        <View accessible className="min-w-32 flex-1">
          <Text strong={!own} size={own ? "subhead" : "body"} selectable>
            {sentUnasked(view) ? words.state(view) : (words.chosen(view) ?? words.state(view))}
          </Text>
          <Text size="footnote" tone="ink-2">
            {words.settledBy(view, bot)}
          </Text>
        </View>
        {under ? (
          <Button size="sm" onPress={() => go(decisionPath(under))}>
            {t("company.decisions.permission.see")}
          </Button>
        ) : null}
      </View>
      {tellsBot(view) && !closed && view.status === "settled" && bot ? (
        <View accessible className="flex-row items-center gap-2 px-1">
          <View className={`size-2 rounded-full ${view.delivered ? "bg-success" : "bg-warning"}`} />
          <Text testID="decision-delivery" size="footnote" className="flex-1">
            {view.delivered
              ? t("company.decisions.delivered", { bot })
              : t("company.decisions.notDelivered", { bot })}
          </Text>
        </View>
      ) : null}
      {later ? (
        <View className="flex-row flex-wrap items-center gap-2.5 rounded-2xl bg-fill-1 px-3.5 py-3">
          <Icon icon={Check} tone="success" />
          <Text size="footnote" className="min-w-32 flex-1">
            {t("company.decisions.reversedLater")}
          </Text>
          <Button size="sm" onPress={() => go(decisionPath(later))}>
            {t("company.decisions.seeReversal")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

/** The facts under the outcome: what waiting costs, the work it belongs to and the person's note. */
function Facts({ view }: { view: DecisionView }) {
  const facts = useDecisionWords().facts(view);
  if (facts.length === 0) return null;
  return (
    <View className="rounded-2xl bg-fill-1 px-4 py-0.5">
      {facts.map((fact, index) => (
        <View
          key={fact.key}
          accessible
          className={`gap-0.5 py-2.5 ${index > 0 ? "border-t border-line" : ""}`}
        >
          <Text size="caption" tone="ink-2">
            {fact.label}
          </Text>
          <Text size="footnote" selectable>
            {fact.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Reversing a settled decision: an answered escalation changes to any other option or to the
 * person's own words, a Bot's own decision is reversed once, and what a Bot was allowed from now on
 * ends. The Bot hears of it either way.
 */
function Reverse({ view, bot }: { view: DecisionView; bot: string }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const lasting = allowsFromNowOn(view);
  const [why, setWhy] = useState("");
  const [writing, setWriting] = useState(false);
  const reverse = useReverse(view);
  const ownersOnly = useOwnersOnly(view);
  const current = useStandingChoice(view);
  const run = (choice?: string) =>
    reverse.mutate(
      { ...(choice ? { choice } : {}), ...(why.trim() ? { note: why } : {}) },
      { onSuccess: () => setWhy("") },
    );
  if (ownersOnly) return null;
  return (
    <View testID="decision-reverse" className="gap-2.5">
      <View className="gap-0.5">
        <DetailHeading>
          {lasting ? t("company.decisions.permission.title") : t("company.decisions.reverse")}
        </DetailHeading>
        <Text size="footnote" tone="ink-2">
          {!lasting
            ? t("company.decisions.reverseHint", { bot })
            : holdsAction(view)
              ? t("company.decisions.permission.actionHint", { bot, action: heldAction(view) })
              : t("company.decisions.permission.sendHint", { bot, ways: words.ways(view) })}
        </Text>
      </View>
      {writing ? (
        <OwnAnswer
          bot={bot}
          busy={reverse.isPending}
          onSend={(said) =>
            reverse.mutate(
              { choice: OWN_ANSWER, note: said },
              { onSuccess: () => setWriting(false) },
            )
          }
          onCancel={() => setWriting(false)}
        />
      ) : (
        <>
          <Field
            testID="reverse-why"
            label={t("company.decisions.reverseWhy")}
            value={why}
            onChangeText={setWhy}
            maxLength={1000}
            autoComplete="off"
          />
          <View className="flex-row flex-wrap gap-2">
            {view.kind === "escalation" && !lasting ? (
              <>
                {reversalOptions(view, current).map((option) => (
                  <Button
                    key={option.id}
                    testID={`reverse-${option.id}`}
                    icon={Undo2}
                    disabled={reverse.isPending}
                    onPress={() => run(option.id)}
                  >
                    {t("company.decisions.reverseTo", { option: option.label })}
                  </Button>
                ))}
                <WriteAnswer disabled={reverse.isPending} onOpen={() => setWriting(true)} />
              </>
            ) : (
              <Button testID="reverse" icon={Undo2} busy={reverse.isPending} onPress={() => run()}>
                {lasting
                  ? t("company.decisions.permission.end")
                  : t("company.decisions.reverseBot")}
              </Button>
            )}
          </View>
        </>
      )}
    </View>
  );
}

/** Answers an escalation as the signed-in person. */
const useAnswer = (view: Pick<DecisionView, "id">) =>
  useAnswerDecision(view, { botName: useBotNames(), ruleError: useRuleError() });

/**
 * An escalation or a held draft where the Bot raised it, in its chat or in the Hub: waiting, with
 * its options to answer in place (an escalation in the person's own words too), or answered, with
 * what was chosen and by whom. Outside the chat (`initial` given, from a list already read) it also
 * names its Bot.
 */
export function EscalationCard({
  decisionId,
  title,
  initial,
}: {
  decisionId: string;
  title: string | null;
  initial?: DecisionView;
}) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const view = useDecisionCard(decisionId, initial);
  const answer = useAnswer({ id: decisionId });
  const [writing, setWriting] = useState(false);
  // A request for the owner shows its options to everyone, and only the owner can pick one.
  const ownersOnly = useOwnersOnly(view);
  const offered = useOffered(view);
  const heading = view ? words.title(view) : (title ?? t("company.decisions.detailTitle"));
  const sum = view ? words.amount(view) : null;
  const named = initial !== undefined && view?.bot ? words.botName(view.bot) : null;

  return (
    <View
      testID={`${view?.kind === "draft" ? "draft" : "escalation"}-${view ? decisionState(view) : "loading"}`}
      accessibilityLabel={heading}
      className="gap-3 rounded-3xl bg-elevated p-3 shadow-card"
    >
      <Pressable
        testID={`open-decision-${decisionId}`}
        accessibilityRole="link"
        accessibilityLabel={`${heading}, ${t("company.decisions.open")}`}
        onPress={() => go(decisionPath(decisionId))}
        className="min-h-11 flex-row items-center gap-3"
      >
        <View className="size-8 items-center justify-center rounded-md bg-accent-soft">
          <Icon icon={Scale} size={16} />
        </View>
        <View className="flex-1">
          <View className="flex-row flex-wrap items-baseline gap-x-2">
            <Text size="subhead" strong className="shrink grow">
              {heading}
            </Text>
            {sum ? (
              <Text size="subhead" strong>
                {sum}
              </Text>
            ) : null}
          </View>
          <Text size="footnote" tone="ink-2">
            {view ? [named, words.state(view)].filter(Boolean).join(" · ") : t("common.loading")}
          </Text>
        </View>
        <RowChevron />
      </Pressable>
      {view ? <RuleChangeText view={view} /> : null}
      {view?.kind === "draft" && view.detail ? (
        <View className="rounded-lg bg-fill-2 px-3 py-2">
          <Text size="subhead" selectable>
            {view.detail}
          </Text>
        </View>
      ) : null}
      {view?.status === "pending" ? (
        <View className="gap-2">
          {writing ? (
            <OwnAnswer
              bot={words.botName(view.bot)}
              busy={answer.isPending}
              onSend={(said) => answer.mutate({ choice: OWN_ANSWER, note: said })}
              onCancel={() => setWriting(false)}
            />
          ) : holdsAction(view) ? null : (
            <View className="flex-row flex-wrap gap-2">
              {/* What lasts is allowed on the decision's page, where its reach is spelled out. */}
              {view.options
                .filter((option) => option.id !== FROM_NOW_ON)
                .map((option) => {
                  const recommended = option.id === view.recommendation;
                  const said = words.option(view, option.id) ?? option.label;
                  return (
                    <Button
                      key={option.id}
                      testID={`answer-${option.id}`}
                      variant={recommended ? "primary" : "secondary"}
                      accessibilityLabel={
                        recommended ? `${said}, ${t("company.decisions.recommended")}` : said
                      }
                      disabled={answer.isPending || ownersOnly}
                      onPress={() => answer.mutate({ choice: option.id })}
                    >
                      {said}
                    </Button>
                  );
                })}
              {view.kind === "escalation" && !ownersOnly ? (
                <WriteAnswer disabled={answer.isPending} onOpen={() => setWriting(true)} />
              ) : null}
            </View>
          )}
          {ownersOnly ? (
            <OwnersOnlyNote />
          ) : holdsAction(view) ? (
            <Small testID="owner-action">{t("company.decisions.ownerAction.open")}</Small>
          ) : offered.some((option) => option.id === FROM_NOW_ON) ? (
            <Small>
              {t("company.decisions.draft.alwaysOnPage", { bot: words.botName(view.bot) })}
            </Small>
          ) : null}
          {view.deadline !== null ? (
            <Small>
              {t("company.decisions.deadline", {
                when: words.moment(view.deadline),
                option: words.option(view, view.silenceDefault) ?? "",
              })}
            </Small>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** The line a delivered decision leaves in the chat, above the Bot's reply to it. */
export function DecisionMadeLine({ decisionId }: { decisionId: string }) {
  const view = useDecisionCard(decisionId);
  const text = useDecisionWords().made(view);
  return (
    <Pressable
      testID="wake-decision"
      accessibilityRole="link"
      accessibilityLabel={text}
      onPress={() => go(decisionPath(decisionId))}
      className="min-h-11 max-w-full flex-row items-center justify-center gap-2 self-center rounded-full px-3 py-1"
    >
      <Icon icon={kindIcon(view)} size={14} tone="ink-2" />
      <Text size="footnote" tone="ink-2" numberOfLines={3} className="shrink">
        {text}
      </Text>
    </Pressable>
  );
}
