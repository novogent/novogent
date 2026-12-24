import type { DecisionView, ReviewItem, ReviewVerdict } from "@novogent/api/schemas/company";
import { decisionState } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton, mainActionClass, MainActionIcon } from "@novogent/ui/components/button";
import { Textarea } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, Pencil, SkipForward, X, type LucideIcon } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { DecisionChat, PLATE, useDecisionWords } from "@/components/company/decisions";
import { refreshDecisionLists } from "@novogent/core/queries";
import { ASK_TEXT, AskDone, useAsker } from "@/components/for-you/ask-card";
import { client, orpc } from "@/utils/orpc";

type Draft = Record<string, { verdict: ReviewVerdict | null; note: string }>;
type Verdicts = { id: string; verdict: ReviewVerdict; note?: string }[];

const VERDICTS = [
  {
    verdict: "approve",
    label: "company.decisions.review.approve",
    said: "company.decisions.review.approved",
    Icon: Check,
  },
  {
    verdict: "change",
    label: "company.decisions.review.change",
    said: "company.decisions.review.toChange",
    Icon: Pencil,
  },
  {
    verdict: "skip",
    label: "company.decisions.review.skip",
    said: "company.decisions.review.skipped",
    Icon: SkipForward,
  },
] as const satisfies readonly {
  verdict: ReviewVerdict;
  label: string;
  said: string;
  Icon: LucideIcon;
}[];

/** The ink plate at the head of a waiting decision, in the dark palette's words. */

/** The 52 px round buttons beside the main answer, ringed by a hairline. */
const RING = "size-13 border border-line text-ink compact:size-13 [&_svg]:size-4.5";

/** Every option has a verdict and every change says what to change. */
const complete = (items: readonly ReviewItem[], draft: Draft) =>
  items.every((item) => {
    const each = draft[item.id];
    return each?.verdict && (each.verdict !== "change" || each.note.trim() !== "");
  });

/**
 * Options a Bot asked a person to review, where it asked, in its chat, For you, the Hub or the
 * decision's page. Waiting, it leads with the ink plate naming the Bot and the decision, lists the
 * options, and answers in one press: approve them all, or skip them all; the pencil opens a verdict
 * and a note on each before they are sent together. Answered, it says who reviewed it and what was
 * said of each option.
 */
export function ReviewCard({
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
  const queryClient = useQueryClient();
  const hintId = useId();
  const decision = useQuery({
    ...orpc.company.decision.queryOptions({ input: { id: decisionId } }),
    ...(initial ? { initialData: initial, staleTime: 30_000 } : {}),
    meta: { ownErrorState: true },
  });
  const view = decision.data;
  const items = view?.review ?? [];
  const waiting = view ? decisionState(view) === "waiting" : true;
  const asker = useAsker(view?.bot ?? null, view?.createdAt ?? null);
  const [draft, setDraft] = useState<Draft>({});
  const [editing, setEditing] = useState(false);
  const send = useMutation({
    mutationFn: (verdicts: Verdicts) => client.company.answerReview({ id: decisionId, verdicts }),
    onSuccess: (answered) => {
      queryClient.setQueryData(
        orpc.company.decision.queryKey({ input: { id: decisionId } }),
        answered,
      );
      refreshDecisionLists(orpc, queryClient);
      toast(
        t(answered.delivered ? "company.decisions.review.sent" : "company.decisions.notDelivered", {
          bot: words.botName(answered.bot),
        }),
      );
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: orpc.company.decision.key() });
      toast.error(
        error instanceof ORPCError && error.code === "ALREADY_SETTLED"
          ? t("company.decisions.alreadySettled")
          : t("company.decisions.review.failed"),
      );
    },
  });
  const change = (id: string, next: Partial<Draft[string]>) =>
    setDraft((was) => ({
      ...was,
      [id]: { verdict: was[id]?.verdict ?? null, note: was[id]?.note ?? "", ...next },
    }));
  const every = (verdict: ReviewVerdict) =>
    send.mutate(items.map((item) => ({ id: item.id, verdict })));
  const sendDraft = () =>
    send.mutate(
      items.map((item) => {
        const each = draft[item.id];
        const note = each?.note.trim() ?? "";
        return { id: item.id, verdict: each?.verdict ?? "skip", ...(note ? { note } : {}) };
      }),
    );
  const ready = complete(items, draft);
  const heading = view ? words.title(view) : (title ?? t("company.decisions.review.title"));
  const sum = view ? words.amount(view) : null;
  const author =
    view?.bot && initial ? (
      <DecisionChat bot={view.bot} topic={view.topic}>
        {words.botName(view.bot)}
      </DecisionChat>
    ) : null;
  const shared = {
    "data-event": "review",
    "data-decision": decisionId,
    "data-state": view ? decisionState(view) : "loading",
    "aria-label": heading,
  };

  if (view && !waiting) {
    const count = (verdict: ReviewVerdict) =>
      String(items.filter((item) => item.verdict === verdict).length);
    return (
      <section {...shared}>
        <AskDone
          botId={asker.id}
          hue={asker.hue}
          title={
            <Link
              to="/company/decisions/$decisionId"
              params={{ decisionId }}
              className="inline-flex min-h-6 items-center hover:underline max-sm:min-h-11 pointer-coarse:min-h-11"
            >
              {[words.state(view), words.amount(view)].filter(Boolean).join(" · ")}
            </Link>
          }
          line={
            <>
              {author ? <>{author} · </> : null}
              {t("company.decisions.review.madeLine", {
                approved: count("approve"),
                changed: count("change"),
                skipped: count("skip"),
              })}
            </>
          }
        >
          {items.length > 0 ? (
            <ol className="flex flex-col px-4 pb-3">
              {items.map((item, index) => (
                <li
                  key={item.id}
                  data-review-item={item.id}
                  className="py-2.5 not-first:separator-t first:pt-1 last:pb-0"
                >
                  <p className={cn("font-medium text-pretty break-words", ASK_TEXT.line)}>
                    {index + 1}. {item.label}
                  </p>
                  <Said item={item} />
                </li>
              ))}
            </ol>
          ) : null}
        </AskDone>
      </section>
    );
  }

  const busy = send.isPending;
  return (
    <section
      {...shared}
      className="max-w-full rounded-3xl border-[1.5px] border-dashed border-ink bg-elevated p-1"
    >
      <div className={cn("rounded-2xl px-4 pt-3.5 pb-4", PLATE)}>
        <div className="flex min-w-0 items-center gap-2">
          {view?.bot ? (
            <BotFace botId={asker.id} hue={asker.hue} size={28} state="waiting" />
          ) : null}
          {view?.bot ? (
            <span className={cn("min-w-0 break-words", ASK_TEXT.name)}>
              {author ?? words.botName(view.bot)}
            </span>
          ) : null}
          <span className={cn("min-w-0 flex-1 truncate text-ink-2", ASK_TEXT.line)}>
            {view ? asker.meta : t("common.loading")}
          </span>
          <span
            className={cn(
              "inline-flex h-6 flex-none items-center rounded-full bg-highlight/16 px-2.5 font-medium text-highlight",
              ASK_TEXT.small,
            )}
          >
            {t("company.decisions.review.tag")}
          </span>
        </div>
        {sum ? (
          <div data-amount className="mt-3 flex items-end gap-3">
            <span className="flex-none font-heading text-figure tabular-nums">{sum}</span>
            <span className="flex min-w-0 flex-col pb-1">
              <Link
                to="/company/decisions/$decisionId"
                params={{ decisionId }}
                className={cn("text-balance break-words hover:underline", ASK_TEXT.name)}
              >
                {heading}
              </Link>
              {view?.amount?.note ? (
                <span className={cn("text-ink-2", ASK_TEXT.line)}>{view.amount.note}</span>
              ) : null}
            </span>
          </div>
        ) : (
          <Link
            to="/company/decisions/$decisionId"
            params={{ decisionId }}
            className="mt-3 block font-heading text-title text-balance break-words hover:underline"
          >
            {heading}
          </Link>
        )}
        {view?.detail ? (
          <p
            className={cn(
              "mt-0.5 line-clamp-4 text-pretty break-words whitespace-pre-line text-ink-2 select-text",
              ASK_TEXT.line,
            )}
          >
            {view.detail}
          </p>
        ) : null}
      </div>
      {items.length > 0 ? (
        <ol className="flex flex-col px-3 py-0.5">
          {items.map((item, index) => (
            <li key={item.id} data-review-item={item.id} className="py-2.5 not-first:hairline-t">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={cn(
                    "grid size-10 flex-none place-items-center rounded-full border border-line tabular-nums",
                    ASK_TEXT.line,
                  )}
                >
                  {index + 1}
                </span>
                <span className="flex min-w-0 flex-col select-text">
                  <span className={cn("text-pretty break-words", ASK_TEXT.text)}>
                    <span className="sr-only">{index + 1}. </span>
                    {item.label}
                  </span>
                  {item.detail ? (
                    <span
                      className={cn(
                        "text-pretty break-words whitespace-pre-line text-ink-2",
                        ASK_TEXT.line,
                      )}
                    >
                      {item.detail}
                    </span>
                  ) : null}
                </span>
              </div>
              {editing ? (
                <Verdict
                  item={item}
                  value={draft[item.id] ?? { verdict: null, note: "" }}
                  disabled={busy}
                  onChange={(next) => change(item.id, next)}
                />
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
      {view ? (
        <div className="flex gap-2 px-1 pt-0.5 pb-1">
          {editing ? (
            <button
              type="button"
              data-review-send
              disabled={!ready || busy}
              aria-busy={busy || undefined}
              aria-describedby={ready ? undefined : hintId}
              onClick={sendDraft}
              className={cn(mainActionClass, "h-13 min-w-0 flex-1 justify-between ps-5 pe-2")}
            >
              <span className="truncate">{t("company.decisions.review.send")}</span>
              <MainActionIcon>{busy ? <Spinner /> : <ArrowUpRight />}</MainActionIcon>
            </button>
          ) : (
            <button
              type="button"
              data-review-all
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={() => every("approve")}
              className={cn(mainActionClass, "h-13 min-w-0 flex-1 justify-between ps-5 pe-2")}
            >
              <span className="truncate">
                {items.length === 1
                  ? t("company.decisions.review.approve")
                  : items.length === 2
                    ? t("company.decisions.review.approveBoth")
                    : t("company.decisions.review.approveAll")}
              </span>
              <MainActionIcon>{busy ? <Spinner /> : <ArrowUpRight />}</MainActionIcon>
            </button>
          )}
          <IconButton
            data-review-edit
            label={t("company.decisions.review.change")}
            aria-pressed={editing}
            disabled={busy}
            onClick={() => setEditing((was) => !was)}
            className={cn(RING, editing && "bg-accent text-accent-ink hover:bg-accent-hover")}
          >
            <Pencil aria-hidden />
          </IconButton>
          <IconButton
            data-review-reject
            label={t("company.decisions.review.reject")}
            disabled={busy}
            onClick={() => every("skip")}
            className={RING}
          >
            <X aria-hidden />
          </IconButton>
        </div>
      ) : null}
      {editing && !ready ? (
        <p id={hintId} className={cn("px-4 pt-1 pb-2 text-pretty text-ink-2", ASK_TEXT.line)}>
          {t("company.decisions.review.sendHint")}
        </p>
      ) : null}
    </section>
  );
}

function Verdict({
  item,
  value,
  disabled,
  onChange,
}: {
  item: ReviewItem;
  value: Draft[string];
  disabled: boolean;
  onChange: (next: Partial<Draft[string]>) => void;
}) {
  const { t } = useTranslation();
  const noteId = useId();
  return (
    <fieldset className="mt-2 flex flex-col gap-2 ps-13">
      <legend className="sr-only">
        {t("company.decisions.review.verdicts", { item: item.label })}
      </legend>
      <div role="radiogroup" className="flex flex-wrap gap-1.5">
        {VERDICTS.map(({ verdict, label, Icon }) => {
          const on = value.verdict === verdict;
          return (
            <button
              key={verdict}
              type="button"
              role="radio"
              aria-checked={on}
              data-verdict={verdict}
              disabled={disabled}
              onClick={() => onChange({ verdict })}
              className={`pressable inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-subhead disabled:opacity-60 compact:min-h-8 ${
                on ? "bg-accent text-accent-ink" : "bg-fill-2 text-ink"
              }`}
            >
              <Icon aria-hidden className="size-3.5" />
              {t(label)}
            </button>
          );
        })}
      </div>
      {value.verdict ? (
        <>
          <label htmlFor={noteId} className="sr-only">
            {t("company.decisions.review.note", { item: item.label })}
          </label>
          <Textarea
            id={noteId}
            name="review-note"
            value={value.note}
            rows={value.verdict === "change" ? 2 : 1}
            maxLength={1000}
            required={value.verdict === "change"}
            disabled={disabled}
            placeholder={
              value.verdict === "change"
                ? t("company.decisions.review.changePlaceholder")
                : t("company.decisions.review.notePlaceholder")
            }
            onChange={(event) => onChange({ note: event.target.value })}
            className={`resize-none bg-fill-2 ${value.verdict === "change" ? "min-h-20" : "min-h-12"}`}
          />
        </>
      ) : null}
    </fieldset>
  );
}

function Said({ item }: { item: ReviewItem }) {
  const { t } = useTranslation();
  const shown = VERDICTS.find((each) => each.verdict === item.verdict);
  if (!shown) return null;
  const { Icon } = shown;
  return (
    <div className="mt-1 flex flex-col gap-1">
      <p
        data-said={item.verdict}
        className={`inline-flex items-center gap-1.5 text-footnote font-medium ${item.verdict === "approve" ? "text-accent" : "text-ink-2"}`}
      >
        <Icon aria-hidden className="size-3.5" />
        {t(shown.said)}
      </p>
      {item.note ? (
        <p className="text-footnote whitespace-pre-line text-pretty break-words select-text">
          {item.note}
        </p>
      ) : null}
    </div>
  );
}
