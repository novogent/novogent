import type { Bot } from "@novogent/api/schemas/bots";
import { FROM_NOW_ON, OWN_ANSWER, type DecisionView } from "@novogent/api/schemas/company";
import {
  allowsFromNowOn,
  answeredInOwnWords,
  decisionState,
  reversalOptions,
  sentUnasked,
  allowedBy,
} from "@novogent/core";
import {
  canReverse,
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
  type DecisionRead,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { FilterPills } from "@novogent/ui/components/filter-pills";
import { SearchField } from "@novogent/ui/components/search-field";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  ListChecks,
  MessageSquare,
  Monitor,
  PencilLine,
  Scale,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { useBotRights } from "@/components/bot-page/rights";
import { Markdown } from "@/components/chat/markdown";
// The open decision draws these two kinds with their own cards, which read this file's words in
// turn; the cycle is safe because neither side touches the other while its module loads.
import { DraftBasisLines, HeldActionView } from "@/components/company/held-action";
import { ReviewCard } from "@/components/company/review-card";
import { TakeoverCard } from "@/components/company/takeover-card";
import { RuleChangeText } from "@/components/company/rule-change";
import { useRuleError } from "@/components/company/rule-sheet";
import { useBotSection } from "@/components/for-you/ask-card";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { sessionQuery } from "@/lib/session";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

/** A decision's words in the person's language, for the person signed in. */
export function useDecisionWords() {
  const session = useQuery({ ...sessionQuery, meta: { ownErrorState: true } });
  return useDecisionText({ botName: useBotNames(), me: session.data?.user.id ?? null });
}

/** Each Bot by its company ID, for the colour of its face. */
function useBotsById(): ReadonlyMap<string, Bot> {
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  return useMemo(() => new Map((bots.data ?? []).map((bot) => [bot.id, bot])), [bots.data]);
}

/**
 * The face a decision shows: its Bot's, or a grey disc with the scale for one no Bot raised (a
 * change of the operating policy). `waiting` adds the pulsing `warning` dot at its corner.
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
  const bots = useBotsById();
  const bot = view.bot ? bots.get(view.bot) : undefined;
  return (
    <span
      className={cn(
        "relative shrink-0",
        size === 40 ? "size-10" : size === 36 ? "size-9" : "size-8",
      )}
    >
      {view.bot ? (
        <BotFace botId={view.bot} size={size} hue={bot ? hueForBot(bot) : undefined} />
      ) : (
        <span
          aria-hidden
          className="grid size-full place-items-center rounded-full bg-fill-2 text-ink-2 [&_svg]:size-1/2"
        >
          {view.kind === "takeover" ? (
            <Monitor />
          ) : view.kind === "review" ? (
            <ListChecks />
          ) : (
            <Scale />
          )}
        </span>
      )}
      {waiting ? <WaitingDot large={size === 40} /> : null}
    </span>
  );
}

/** The pulsing `warning` dot at the corner of a face that waits for the person. */
export function WaitingDot({ large = false }: { large?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute -end-px -bottom-px animate-pulse rounded-full bg-warning ring-2 ring-elevated",
        large ? "size-3" : "size-2.75",
      )}
    />
  );
}

/** Reverses a settled decision, naming its Bot as the roster does. */
const useReverse = (view: Parameters<typeof useReverseDecision>[0]) =>
  useReverseDecision(view, useBotNames());

/**
 * One decision in the phone's list: its Bot's face (with the waiting dot), its title and line,
 * opening its page. A Bot's own decision is reversed from the row itself, and says so once it is.
 */
export function DecisionRow({ view }: { view: DecisionView }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const reverse = useReverse(view);
  const title = words.title(view);
  const row = words.row(view);
  const own = view.kind === "decision";
  return (
    <li className="flex min-h-17 items-center gap-3 ps-3.5 pe-2.5 not-first:separator-t [--ng-separator-end:0.875rem] [--ng-separator-start:4.125rem]">
      <Link
        id={`decision-${view.id}`}
        to="/company/decisions/$decisionId"
        params={{ decisionId: view.id }}
        className="flex min-w-0 flex-1 items-center gap-3 self-stretch rounded-xl focus-visible:-outline-offset-2"
      >
        <DecisionFace view={view} size={40} waiting={view.status === "pending"} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline gap-2 font-heading text-subhead font-medium">
            <span className="min-w-0 flex-1 truncate">{title}</span>
            {row.amount ? (
              <span data-amount className="flex-none tabular-nums">
                {row.amount}
              </span>
            ) : null}
          </span>
          <span className="truncate text-footnote text-ink-2">{row.line}</span>
        </span>
      </Link>
      {own && view.reversedBy ? (
        <span className="flex h-8 shrink-0 items-center gap-1 px-1 text-caption text-ink-2">
          <Check aria-hidden className="size-3.5 text-success" strokeWidth={2.4} />
          {t("company.decisions.pill.reversed")}
        </span>
      ) : own ? (
        <Button
          size="sm"
          data-action="reverse-row"
          aria-label={t("company.decisions.undoRow", { title })}
          busy={reverse.isPending}
          onClick={() => reverse.mutate({})}
        >
          {t("company.decisions.reverseBot")}
        </Button>
      ) : (
        <ChevronRight aria-hidden className="size-4.5 shrink-0 text-ink-3" strokeWidth={2} />
      )}
    </li>
  );
}

/**
 * One decision in the wide frame's list beside the open one: a 54 px row with its face, title and
 * line, lit while its decision is open.
 */
export function DecisionPaneRow({ view }: { view: DecisionView }) {
  const words = useDecisionWords();
  const row = words.row(view);
  return (
    <li>
      <Link
        id={`decision-${view.id}`}
        to="/company/decisions/$decisionId"
        params={{ decisionId: view.id }}
        className="flex h-13.5 items-center gap-3 rounded-xl px-3 transition-colors hover:bg-fill-1 focus-visible:-outline-offset-2 data-[status=active]:bg-fill-1"
      >
        <DecisionFace view={view} size={36} waiting={view.status === "pending"} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-baseline gap-2 font-heading font-medium">
            <span className="min-w-0 flex-1 truncate text-subhead compact:text-title">
              {words.title(view)}
            </span>
            {row.amount ? (
              <span
                data-amount
                className="flex-none text-footnote tabular-nums compact:text-subhead"
              >
                {row.amount}
              </span>
            ) : null}
          </span>
          <span className="truncate text-footnote text-ink-2 compact:text-subhead">{row.line}</span>
        </span>
      </Link>
    </li>
  );
}

/** All, Waiting (with the `warning` dot) and Decided over the list, each with its count. */
export function DecisionFilters() {
  const { t } = useTranslation();
  const browse = useBrowse();
  return (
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
  );
}

/**
 * The precedent search: words every decision it keeps holds in its title, detail or note, as Bots
 * look for an earlier case before they bring one, with that hint under it.
 */
export function DecisionSearch({
  autoFocus = false,
  className,
}: {
  autoFocus?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const browse = useBrowse();
  const hintId = useId();
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <SearchField
        name="decision-search"
        label={t("company.decisions.search")}
        value={browse.typed}
        onChange={browse.setTyped}
        describedBy={hintId}
        autoFocus={autoFocus}
      />
      <p id={hintId} className="px-3.5 text-caption text-pretty text-ink-3 compact:text-footnote">
        {t("company.decisions.searchHint")}
      </p>
    </div>
  );
}

/** The ink plate at the head of an open decision or a review, in the dark palette's words. */
export const PLATE = "scheme-dark bg-plate text-ink";

/** The card an open item stands in beside its list: a decision, a Bot's ask, a request. */
export const DETAIL_CARD = "card flex min-w-0 flex-col gap-4.5 p-2 pb-5";

/** A heading inside an open item, 16 px under a finger and 15 px for a mouse. */
export const DETAIL_HEADING = "font-heading text-body font-medium compact:text-title";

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
  if (decision.loading) return <ListSkeleton label={t("common.loading")} rows={3} />;
  if (decision.gone) return <EmptyState role="alert">{t("company.decisions.notFound")}</EmptyState>;
  return (
    <LoadError
      message={t("company.decisions.loadError")}
      retry={t("common.retry")}
      onRetry={decision.retry}
    />
  );
}

/**
 * One open decision: the plate with its Bot and title, why it came, the answer while it waits or
 * the outcome once settled, its facts, and the reversal. A takeover or a review is its own card,
 * with the outcome under it once settled. `titled` leaves the title to the page on a phone.
 */
export function DecisionDetail({ view, titled = true }: { view: DecisionView; titled?: boolean }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const titleId = useId();
  const reasonId = useId();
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
      <div className="flex min-w-0 flex-col gap-4">
        {view.kind === "takeover" ? (
          <TakeoverCard decisionId={view.id} title={view.title} initial={view} />
        ) : (
          <ReviewCard decisionId={view.id} title={view.title} initial={view} />
        )}
        {waiting ? null : (
          <article aria-label={title} className="card flex flex-col gap-4.5 p-2 pt-4 pb-5">
            <Outcome view={view} bot={bot} />
            <Facts view={view} />
          </article>
        )}
      </div>
    );

  const reason =
    view.kind === "reversal"
      ? answeredInOwnWords(view)
        ? null
        : view.note
      : view.kind === "draft"
        ? null
        : view.detail;
  return (
    <article
      {...(titled ? { "aria-labelledby": titleId } : { "aria-label": title })}
      className={DETAIL_CARD}
    >
      <Plate view={view} title={titled ? <PlateTitle id={titleId}>{title}</PlateTitle> : null} />
      <RuleChangeText view={view} className="mx-3" />
      {view.kind === "draft" ? (
        <div className="mx-3">
          <HeldActionView view={view} />
          <DraftBasisLines view={view} />
        </div>
      ) : null}
      {reason ? (
        <section aria-labelledby={reasonId} className="px-3">
          <h3 id={reasonId} className={DETAIL_HEADING}>
            {view.kind === "reversal"
              ? t("company.decisions.whyReversed")
              : t("company.decisions.why")}
          </h3>
          {/* Bots write their reasons in Markdown, as they write in chat. */}
          <div className="mt-1.5 max-w-155 text-subhead font-normal text-pretty break-words compact:text-title">
            <Markdown text={reason} />
          </div>
        </section>
      ) : null}
      {/* What waiting costs and the work it holds up are read before the answer, not after it. */}
      {waiting ? null : <Outcome view={view} bot={bot} />}
      <Facts view={view} />
      {waiting ? <Answer view={view} bot={bot} /> : null}
      {canReverse(view) ? <Reverse view={view} bot={bot} /> : null}
      {view.reverses ? (
        <Link
          to="/company/decisions/$decisionId"
          params={{ decisionId: view.reverses }}
          className="pressable mx-3 inline-flex h-10 items-center gap-1.5 self-start rounded-full bg-fill-1 px-4 text-subhead font-medium hover:bg-fill-2 compact:text-body pointer-coarse:h-11 [&_svg]:size-4"
        >
          {t("company.decisions.seeOriginal")}
          <ArrowRight aria-hidden />
        </Link>
      ) : null}
    </article>
  );
}

/**
 * The plate: the Bot's face, who brought or made the decision and when, where it stands, the way
 * to the Bot's chat, then the title.
 */
function Plate({ view, title }: { view: DecisionView; title: ReactNode }) {
  const words = useDecisionWords();
  const section = useBotSection(view.bot);
  return (
    <DetailPlate
      face={<DecisionFace view={view} size={32} />}
      by={<span className="break-words whitespace-normal">{words.by(view)}</span>}
      meta={[section, words.when(view.createdAt)].filter(Boolean).join(" · ")}
      pill={words.pill(view)}
      waiting={decisionState(view) === "waiting"}
      // A rule was asked for in its asker's own chat, which the person here cannot open.
      chat={view.kind === "rule" ? null : view.bot}
      topic={view.topic}
    >
      {title}
      <DecisionSum view={view} />
    </DetailPlate>
  );
}

/** Open the conversation in which the Bot raised the decision. */
export function DecisionChat({
  bot,
  topic,
  children,
  className,
}: {
  bot: string;
  topic?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      to="/bots/$botId"
      params={{ botId: bot }}
      search={topic ? { topic } : {}}
      className={
        className ??
        "rounded-sm break-words whitespace-normal hover:underline focus-visible:-outline-offset-2"
      }
    >
      {children}
    </Link>
  );
}

/**
 * The ink plate at the head of an open item, a decision, a Bot's ask or a request: its face, who
 * brought it, where it sits and when, the pill saying where it stands (lime while it waits), the
 * way to the Bot's chat, and under them its title.
 */
export function DetailPlate({
  face,
  by,
  meta,
  pill,
  waiting,
  chat,
  topic,
  group,
  children,
}: {
  face: ReactNode;
  by: ReactNode;
  meta: string;
  pill: string;
  waiting: boolean;
  /** The Bot whose chat the plate opens; none for an item no Bot brought. */
  chat: string | null;
  topic?: string | null;
  /** The group it was asked in, which the plate opens instead. */
  group?: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const opens =
    "pressable inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full bg-fill-3 px-3 text-footnote font-medium hover:bg-fill-2 max-sm:w-11 max-sm:px-0 compact:text-subhead pointer-coarse:h-11 [&_svg]:size-4";
  return (
    <div className={cn(PLATE, "rounded-2xl pt-4 ps-4.5 pe-4 pb-4.5")}>
      <div className="flex items-center gap-2.5">
        {face}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-subhead font-medium compact:text-body">{by}</span>
          <span className="truncate text-caption text-ink-2 compact:text-footnote">{meta}</span>
        </span>
        <span
          className={cn(
            "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-caption font-medium compact:text-footnote",
            waiting ? "bg-highlight/16 text-highlight" : "bg-fill-3",
          )}
        >
          {pill}
        </span>
        {group ? (
          <Link to="/groups/$groupId" params={{ groupId: group }} className={opens}>
            <MessageSquare aria-hidden />
            <span className="max-sm:sr-only">{t("roster.now.openGroup")}</span>
          </Link>
        ) : chat ? (
          <DecisionChat bot={chat} topic={topic} className={opens}>
            <MessageSquare aria-hidden />
            <span className="max-sm:sr-only">{t("company.decisions.openChat")}</span>
          </DecisionChat>
        ) : null}
      </div>
      {children}
    </div>
  );
}

/** An open item's title on its plate, where the page above does not already carry it. */
export function PlateTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mt-3.5 font-heading text-headline text-balance break-words">
      {children}
    </h2>
  );
}

/**
 * The money a decision spends or commits on its ink plate, in Roundo's figure size, with the few
 * words its Bot gave on what it covers; nothing when it named no money.
 */
export function DecisionSum({ view, className }: { view: DecisionView; className?: string }) {
  const words = useDecisionWords();
  const sum = words.amount(view);
  if (!sum) return null;
  return (
    <p data-amount className={cn("mt-1 flex flex-wrap items-baseline gap-x-2.5", className)}>
      <span className="font-heading text-figure tabular-nums">{sum}</span>
      {view.amount?.note ? (
        <span className="text-footnote text-ink-2">{view.amount.note}</span>
      ) : null}
    </p>
  );
}

/** A button whose words a Bot wrote: as tall as they need. */
const WRAPPING_BUTTON =
  "h-auto min-h-10 py-2 whitespace-normal pointer-coarse:h-auto pointer-coarse:min-h-11";

/** The answers the person here may give. */
function useOffered(view: Pick<DecisionView, "kind" | "bot" | "data" | "options"> | undefined) {
  const { may } = useBotRights(view?.bot ?? "");
  return offeredOptions(view, may("manage"));
}

function OwnersOnlyNote() {
  const { t } = useTranslation();
  return (
    <p className="text-footnote text-pretty text-ink-2" data-note="for-owner">
      {t("company.decisions.forOwner")}
    </p>
  );
}

/** Opens the field for an answer in the person's own words, beside a decision's options. */
function WriteAnswer({
  disabled,
  returned,
  onOpen,
}: {
  disabled: boolean;
  /** The field was just closed, so the focus comes back here. */
  returned: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Button
      name="write-answer"
      autoFocus={returned}
      disabled={disabled}
      icon={<PencilLine aria-hidden />}
      onClick={onOpen}
    >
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
  const ready = words.trim().length > 0;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !busy) onSend(words.trim());
      }}
    >
      <Field
        label={t("company.decisions.own.label")}
        hint={t("company.decisions.own.hint", { bot })}
      >
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            name="own-answer"
            autoFocus
            rows={3}
            maxLength={1000}
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={busy} onClick={onCancel}>
          {t("company.decisions.own.back")}
        </Button>
        <Button variant="primary" type="submit" name="send-answer" busy={busy} disabled={!ready}>
          {t("company.decisions.own.send")}
        </Button>
      </div>
    </form>
  );
}

/**
 * What should change, asked after Cancel on a held draft: the words go to the Bot, which may send a
 * corrected version that waits again. Left empty, the draft is only cancelled.
 */
function CancelDraft({
  bot,
  busy,
  onCancel,
  onBack,
}: {
  bot: string;
  busy: boolean;
  onCancel: (note?: string) => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const [words, setWords] = useState("");
  const note = words.trim();
  return (
    <form
      data-cancel-draft
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) onCancel(note || undefined);
      }}
    >
      <Field
        label={t("company.decisions.draft.change.label")}
        hint={t("company.decisions.draft.change.hint", { bot })}
      >
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            name="draft-change"
            autoFocus
            rows={2}
            maxLength={1000}
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={busy} onClick={onBack}>
          {t("company.decisions.own.back")}
        </Button>
        <Button variant="primary" type="submit" name="cancel-draft" busy={busy}>
          {note
            ? t("company.decisions.draft.change.send", { bot })
            : t("company.decisions.draft.change.only")}
        </Button>
      </div>
    </form>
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
  const [writing, setWriting] = useState<boolean | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const headId = useId();
  const ownersOnly = useOwnersOnly(view);
  const options = useOffered(view);
  if (cancelling)
    return (
      <section aria-labelledby={headId} className="flex flex-col gap-2 px-3">
        <h3 id={headId} className={cn(DETAIL_HEADING, "mb-0.5")}>
          {t("company.decisions.answer")}
        </h3>
        <CancelDraft
          bot={bot}
          busy={answer.isPending}
          onCancel={(note) => answer.mutate({ choice: "cancel", ...(note ? { note } : {}) })}
          onBack={() => setCancelling(false)}
        />
      </section>
    );
  if (writing)
    return (
      <section aria-labelledby={headId} className="flex flex-col gap-2 px-3">
        <h3 id={headId} className={cn(DETAIL_HEADING, "mb-0.5")}>
          {t("company.decisions.answer")}
        </h3>
        <OwnAnswer
          bot={bot}
          busy={answer.isPending}
          onSend={(words) => answer.mutate({ choice: OWN_ANSWER, note: words })}
          onCancel={() => setWriting(false)}
        />
        <AnswerHint view={view} bot={bot} />
      </section>
    );
  return (
    <section aria-labelledby={headId} className="flex flex-col gap-2 px-3">
      <h3 id={headId} className={cn(DETAIL_HEADING, "mb-0.5")}>
        {t("company.decisions.answer")}
      </h3>
      {view.kind === "escalation" || ownersOnly ? null : (
        <Field
          label={t("company.decisions.note", { bot })}
          hint={t("company.decisions.noteHint")}
          className="mb-1.5"
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              name="decision-note"
              value={note}
              maxLength={1000}
              autoComplete="off"
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </Field>
      )}
      <div role="group" aria-labelledby={headId} className="flex flex-col gap-2">
        {options.map((option) => {
          const recommended = option.id === view.recommendation;
          return (
            <button
              key={option.id}
              id={`option-${option.id}`}
              type="button"
              disabled={answer.isPending || ownersOnly}
              aria-describedby={option.id === FROM_NOW_ON ? "from-now-on" : undefined}
              onClick={() =>
                view.kind === "draft" && option.id === "cancel" && !note.trim()
                  ? setCancelling(true)
                  : answer.mutate({
                      choice: option.id,
                      ...(note.trim() ? { note } : {}),
                      // `DecisionDetail` prints the call or the message above these buttons.
                      ...(option.id === FROM_NOW_ON || (holdsAction(view) && option.id === "allow")
                        ? { callShown: true as const }
                        : {}),
                    })
              }
              className={cn(
                "pressable flex min-h-12 items-center gap-2.5 rounded-full py-1.5 ps-4.5 pe-1.5 text-start disabled:opacity-50",
                recommended
                  ? "bg-accent text-accent-ink hover:bg-accent-hover"
                  : "bg-fill-1 text-ink hover:bg-fill-2",
              )}
            >
              <span className="min-w-0 flex-1 text-subhead font-medium break-words compact:text-title">
                {words.option(view, option.id) ?? option.label}
              </span>
              {recommended ? (
                <span className="shrink-0 text-footnote opacity-72 compact:text-subhead">
                  {t("company.decisions.recommended")}
                </span>
              ) : null}
              <span
                aria-hidden
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-4.5 [&_svg]:stroke-2",
                  recommended ? "bg-highlight text-highlight-ink" : "bg-elevated text-ink",
                )}
              >
                <ArrowUpRight />
              </span>
            </button>
          );
        })}
      </div>
      {!ownersOnly && options.some((option) => option.id === FROM_NOW_ON) ? (
        <p
          id="from-now-on"
          className="mx-1.5 text-caption text-pretty break-words text-ink-2 compact:text-footnote"
        >
          {words.alwaysHint(view, bot)}
        </p>
      ) : null}
      {ownersOnly ? (
        <OwnersOnlyNote />
      ) : view.kind === "escalation" ? (
        <div>
          <WriteAnswer
            disabled={answer.isPending}
            returned={writing === false}
            onOpen={() => setWriting(true)}
          />
        </div>
      ) : null}
      <AnswerHint view={view} bot={bot} />
    </section>
  );
}

/** What follows from the answer, or from none by the deadline. */
function AnswerHint({ view, bot }: { view: DecisionView; bot: string }) {
  const words = useDecisionWords();
  return (
    <p className="mx-1.5 text-caption text-pretty text-ink-2 compact:text-footnote">
      {words.hint(view, bot)}
    </p>
  );
}

/** What was decided, by whom and when, and whether the Bot has heard it. */
function Outcome({ view, bot }: { view: DecisionView; bot: string }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const headId = useId();
  const option = words.chosen(view);
  const closed = decisionState(view) === "closed";
  const under = allowedBy(view);
  return (
    <section aria-labelledby={headId} className="flex flex-col gap-2.5 px-3">
      <h3 id={headId} className={DETAIL_HEADING}>
        {t("company.decisions.outcome")}
      </h3>
      <div
        id="decision-outcome"
        className="flex items-center gap-3 rounded-2xl bg-fill-1 py-3 ps-3.5 pe-3"
      >
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-ink [&_svg]:size-4.5"
        >
          <Check strokeWidth={2.4} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={cn(
              "break-words",
              answeredInOwnWords(view)
                ? "text-subhead whitespace-pre-line select-text compact:text-title compact:font-normal"
                : "font-heading text-body font-medium compact:text-title",
            )}
          >
            {sentUnasked(view) ? words.state(view) : (option ?? words.state(view))}
          </span>
          <span className="text-footnote text-ink-2 compact:text-subhead">
            {words.settledBy(view, bot)}
          </span>
        </span>
        {under ? (
          <Link
            to="/company/decisions/$decisionId"
            params={{ decisionId: under }}
            className="shrink-0 text-footnote font-medium underline-offset-2 hover:underline compact:text-subhead"
          >
            {t("company.decisions.permission.see")}
          </Link>
        ) : null}
      </div>
      {tellsBot(view) && !closed && view.status === "settled" && bot ? (
        <p
          id="decision-delivery"
          className="flex items-center gap-2 px-1 text-footnote compact:text-subhead"
        >
          <span
            aria-hidden
            className={cn(
              "size-2 shrink-0 rounded-full",
              view.delivered ? "bg-success" : "bg-warning",
            )}
          />
          {view.delivered
            ? t("company.decisions.delivered", { bot })
            : t("company.decisions.notDelivered", { bot })}
        </p>
      ) : null}
      {view.reversedBy ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl bg-fill-1 py-3 ps-3.5 pe-3"
        >
          <Check aria-hidden className="size-4.5 shrink-0 text-success" strokeWidth={2.4} />
          <span className="min-w-0 flex-1 text-footnote compact:text-subhead">
            {t("company.decisions.reversedLater")}
          </span>
          <Link
            to="/company/decisions/$decisionId"
            params={{ decisionId: view.reversedBy }}
            className="shrink-0 text-footnote font-medium underline-offset-2 hover:underline compact:text-subhead"
          >
            {t("company.decisions.seeReversal")}
          </Link>
        </div>
      ) : null}
    </section>
  );
}

/** The facts under the outcome: what waiting costs, the work it belongs to and the person's note. */
function Facts({ view }: { view: DecisionView }) {
  const facts = useDecisionWords().facts(view);
  if (facts.length === 0) return null;
  return (
    <dl className="mx-3 rounded-2xl bg-fill-1 px-4 py-0.5">
      {facts.map((fact) => (
        <div key={fact.key} className="py-2.5 not-first:border-t not-first:border-line">
          <dt className="text-caption text-ink-3 compact:text-footnote">{fact.label}</dt>
          <dd className="mt-0.5 text-footnote whitespace-pre-line text-pretty break-words select-text compact:text-subhead">
            {fact.text}
          </dd>
        </div>
      ))}
    </dl>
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
  const [writing, setWriting] = useState<boolean | null>(null);
  const headId = useId();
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
    <section id="decision-reverse" aria-labelledby={headId} className="flex flex-col gap-2.5 px-3">
      <div>
        <h3 id={headId} className={DETAIL_HEADING}>
          {lasting ? t("company.decisions.permission.title") : t("company.decisions.reverse")}
        </h3>
        <p className="mt-0.5 text-footnote text-pretty break-words text-ink-2 compact:text-subhead">
          {lasting ? words.permissionHint(view, bot) : t("company.decisions.reverseHint", { bot })}
        </p>
      </div>
      {writing ? (
        <OwnAnswer
          bot={bot}
          busy={reverse.isPending}
          onSend={(words) =>
            reverse.mutate(
              { choice: OWN_ANSWER, note: words },
              { onSuccess: () => setWriting(null) },
            )
          }
          onCancel={() => setWriting(false)}
        />
      ) : (
        <>
          <Field label={t("company.decisions.reverseWhy")}>
            {({ id }) => (
              <Input
                id={id}
                name="reverse-why"
                value={why}
                maxLength={1000}
                autoComplete="off"
                onChange={(event) => setWhy(event.target.value)}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            {view.kind === "escalation" && !lasting ? (
              <>
                {reversalOptions(view, current).map((option) => (
                  // A Bot writes the options, so a long one wraps instead of running out of the card.
                  <Button
                    key={option.id}
                    id={`reverse-${option.id}`}
                    icon={<Undo2 aria-hidden />}
                    disabled={reverse.isPending}
                    onClick={() => run(option.id)}
                    className={WRAPPING_BUTTON}
                  >
                    {t("company.decisions.reverseTo", { option: option.label })}
                  </Button>
                ))}
                <WriteAnswer
                  disabled={reverse.isPending}
                  returned={writing === false}
                  onOpen={() => setWriting(true)}
                />
              </>
            ) : (
              <Button icon={<Undo2 aria-hidden />} busy={reverse.isPending} onClick={() => run()}>
                {lasting
                  ? t("company.decisions.permission.end")
                  : t("company.decisions.reverseBot")}
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** Answers an escalation as the signed-in person. */
const useAnswer = (view: Pick<DecisionView, "id"> & Partial<Pick<DecisionView, "copies">>) =>
  useAnswerDecision(view, { botName: useBotNames(), ruleError: useRuleError() });

/**
 * The head of a decision card: its icon, title, state (and its Bot when `named`, outside the
 * Bot's own chat) and the link to the decision's page.
 */
function DecisionCardHead({
  Icon,
  heading,
  view,
  named,
  decisionId,
}: {
  Icon: LucideIcon;
  heading: string;
  view: DecisionView | undefined;
  named: boolean;
  decisionId: string;
}) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const sum = view ? words.amount(view) : null;
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-8 flex-none place-items-center rounded-md bg-accent-soft text-accent">
        <Icon aria-hidden className="size-4" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2 text-subhead font-medium">
          <span className="min-w-0 flex-1 text-pretty break-words">{heading}</span>
          {sum ? (
            <span data-amount className="flex-none font-heading tabular-nums">
              {sum}
            </span>
          ) : null}
        </p>
        <p className="text-footnote text-ink-2">
          {view
            ? [named && view.bot ? words.botName(view.bot) : null, words.state(view)]
                .filter(Boolean)
                .join(" · ")
            : t("common.loading")}
        </p>
      </div>
      <Link
        to="/company/decisions/$decisionId"
        params={{ decisionId }}
        className={buttonVariants({ variant: "accent" })}
      >
        {t("company.decisions.open")}
        <ChevronRight aria-hidden />
      </Link>
    </div>
  );
}

/**
 * An escalation or a held draft where the Bot raised it, in its chat or in the Hub: waiting, with
 * its options to answer in place (an escalation in the person's own words too), or answered, with what was chosen and by whom. Outside the chat
 * (`initial` given, from a list already read) it also names its Bot.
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
  const answer = useAnswer(view ?? { id: decisionId });
  const waiting = view?.status === "pending";
  const [writing, setWriting] = useState<boolean | null>(null);
  const [cancelling, setCancelling] = useState(false);
  // A request for the owner shows its options to everyone, and only the owner can pick one.
  const ownersOnly = useOwnersOnly(view);
  const offered = useOffered(view);
  const heading = view ? words.title(view) : (title ?? t("company.decisions.detailTitle"));
  const first = view?.copies?.[0]?.id;

  // The copies of one message are answered on the card of the first of them.
  if (first && first !== decisionId)
    return (
      <p
        data-event="draft"
        data-decision={decisionId}
        data-copy-of={first}
        className="max-w-full px-3 text-footnote text-ink-2"
      >
        <Link
          to="/company/decisions/$decisionId"
          params={{ decisionId: first }}
          className="flex min-h-11 items-center break-words hover:underline"
        >
          {t("company.decisions.draft.copyOf", { to: view?.title ?? "" })}
        </Link>
      </p>
    );

  return (
    <section
      data-event={view?.kind === "draft" ? "draft" : "escalation"}
      data-decision={decisionId}
      data-state={view ? decisionState(view) : "loading"}
      aria-label={heading}
      className="max-w-full card p-3"
    >
      <DecisionCardHead
        Icon={Scale}
        heading={heading}
        view={view}
        named={initial !== undefined}
        decisionId={decisionId}
      />
      {view ? <RuleChangeText view={view} className="mt-3" /> : null}
      {view?.kind === "draft" ? (
        <div className="mt-3">
          <HeldActionView view={view} />
          <DraftBasisLines view={view} />
        </div>
      ) : null}
      {view && waiting ? (
        <div className="mt-3 space-y-2">
          {writing ? (
            <OwnAnswer
              bot={words.botName(view.bot)}
              busy={answer.isPending}
              onSend={(said) => answer.mutate({ choice: OWN_ANSWER, note: said })}
              onCancel={() => setWriting(false)}
            />
          ) : cancelling ? (
            <CancelDraft
              bot={words.botName(view.bot)}
              busy={answer.isPending}
              onCancel={(note) => answer.mutate({ choice: "cancel", ...(note ? { note } : {}) })}
              onBack={() => setCancelling(false)}
            />
          ) : holdsAction(view) ? null : (
            <div
              role="group"
              aria-label={t("company.decisions.answer")}
              className="flex flex-wrap gap-2"
            >
              {/* What lasts is allowed on the decision's page, where its reach is spelled out. */}
              {view.options
                .filter((option) => option.id !== FROM_NOW_ON)
                .map((option) => (
                  <Button
                    key={option.id}
                    variant={option.id === view.recommendation ? "primary" : "secondary"}
                    name="answer"
                    value={option.id}
                    disabled={answer.isPending || ownersOnly}
                    onClick={() =>
                      view.kind === "draft" && option.id === "cancel"
                        ? setCancelling(true)
                        : answer.mutate({ choice: option.id })
                    }
                    className={WRAPPING_BUTTON}
                  >
                    {words.option(view, option.id) ?? option.label}
                    {option.id === view.recommendation ? (
                      <span className="sr-only">, {t("company.decisions.recommended")}</span>
                    ) : null}
                  </Button>
                ))}
              {view.kind === "escalation" && !ownersOnly ? (
                <WriteAnswer
                  disabled={answer.isPending}
                  returned={writing === false}
                  onOpen={() => setWriting(true)}
                />
              ) : null}
            </div>
          )}
          {ownersOnly ? (
            <OwnersOnlyNote />
          ) : holdsAction(view) ? (
            <p className="text-footnote text-pretty text-ink-2" data-note="owner-action">
              {t("company.decisions.ownerAction.open")}
            </p>
          ) : view && offered.some((option) => option.id === FROM_NOW_ON) ? (
            <p className="text-footnote text-pretty text-ink-2" data-note="from-now-on">
              {words.alwaysOnPage(view)}
            </p>
          ) : null}
          {view.deadline !== null ? (
            <p className="text-footnote text-pretty text-ink-2">
              {t("company.decisions.deadline", {
                when: words.moment(view.deadline),
                option: words.option(view, view.silenceDefault) ?? "",
              })}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** The line a delivered decision leaves in the chat, above the Bot's reply to it. */
export function DecisionMadeLine({ decisionId }: { decisionId: string }) {
  const view = useDecisionCard(decisionId);
  const text = useDecisionWords().made(view);
  return (
    <Link
      to="/company/decisions/$decisionId"
      params={{ decisionId }}
      data-wake="decision"
      className="pressable mx-auto flex min-h-11 max-w-full items-center justify-center gap-2 rounded-full px-3 text-footnote text-ink-2"
    >
      {view?.kind === "takeover" ? (
        <Monitor aria-hidden className="size-3.5 flex-none" />
      ) : view?.kind === "review" ? (
        <ListChecks aria-hidden className="size-3.5 flex-none" />
      ) : (
        <Scale aria-hidden className="size-3.5 flex-none" />
      )}
      <span className="min-w-0 truncate">{text}</span>
    </Link>
  );
}
