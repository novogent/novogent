import { helperOut, helperSeconds, helperTree, type Helper, type HelperNode } from "@novogent/core";
import {
  hasHelperNote,
  helperDoing,
  useChatWords,
  useHelperSteps,
  useNow,
  useTellHelper,
  type HelperChat,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Textarea } from "@novogent/ui/components/field";
import { Skeleton } from "@novogent/ui/components/skeleton";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { Check, ChevronDown, CircleDashed, CircleStop, Square, Users, X } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { botBubble } from "./bubbles";
import { Markdown } from "./markdown";
import { StepList } from "./work-line";

type Stop = (id: string) => Promise<void>;
/** The chat the helpers were sent off in, with the name of its Bot. */
type Sender = HelperChat & { botName: string };

/**
 * The helpers a Bot sent off, as one card: how many are back, and under it each one's task, what it
 * does now or came back with, and its time. The ones a helper sent off itself stand under it.
 */
export function HelperCards({
  helpers,
  onStop,
  ...chat
}: Sender & { helpers: Helper[]; onStop: Stop }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const listId = useId();
  if (helpers.length === 0) return null;
  const back = helpers.filter((helper) => !helperOut(helper)).length;
  return (
    <section
      aria-label={t("chat.helpers.title")}
      data-helpers
      className={cn(botBubble, "w-full max-w-xl py-1")}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center gap-2.5 text-start text-footnote"
      >
        <Users aria-hidden className="size-4.5 shrink-0 text-ink-2" />
        <span className="min-w-0 flex-1 truncate font-medium">{t("chat.helpers.title")}</span>
        <span aria-live="polite" className="shrink-0 text-ink-2 tabular-nums">
          {t("chat.helpers.back", { done: back, count: helpers.length })}
        </span>
        <Chevron open={open} />
      </button>
      {open ? <HelperList id={listId} chat={chat} helpers={helpers} onStop={onStop} /> : null}
    </section>
  );
}

/** The line that says the helpers came back; it opens what each one brought. */
export function HelpersBack({
  helpers,
  dimmed,
  ...chat
}: Sender & { helpers: Helper[]; dimmed: boolean }) {
  const { t } = useTranslation();
  // Words that never reached a helper show where it went.
  const [open, setOpen] = useState(() => helpers.some(hasHelperNote));
  const listId = useId();
  const failed = helpers.filter((helper) => helper.status === "failed").length;
  return (
    <div className={cn("flex flex-col items-center gap-1", dimmed && "opacity-40")}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 max-w-full items-center gap-2 rounded-full px-3 text-footnote text-ink-2 transition-colors duration-100 hover:bg-fill-1 hover:text-ink"
      >
        <Users aria-hidden className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate" data-wake="helpers">
          {t("chat.wake.helpers")}
          {failed > 0 ? ` · ${t("chat.helpers.notDone", { count: failed })}` : null}
        </span>
        <Chevron open={open} />
      </button>
      {open ? (
        <div className={cn(botBubble, "w-full max-w-xl self-start py-1")}>
          <HelperList id={listId} chat={chat} helpers={helpers} />
        </div>
      ) : null}
    </div>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <ChevronDown
      aria-hidden
      className={cn(
        "size-4 shrink-0 text-ink-3 transition-transform duration-200",
        open && "rotate-180",
      )}
    />
  );
}

function HelperList({
  id,
  chat,
  helpers,
  onStop,
}: {
  id: string;
  chat: Sender;
  helpers: Helper[];
  onStop?: Stop;
}) {
  const { t } = useTranslation();
  const now = useNow(helpers.some((helper) => helper.status === "running"));
  return (
    <ul id={id} aria-label={t("chat.helpers.title")} className="flex flex-col pb-1">
      {helperTree(helpers).map((node) => (
        <HelperRow key={node.helper.id} chat={chat} node={node} now={now} onStop={onStop} />
      ))}
    </ul>
  );
}

function HelperRow({
  chat,
  node,
  now,
  onStop,
}: {
  chat: Sender;
  node: HelperNode;
  now: number;
  onStop?: Stop;
}) {
  const words = useChatWords();
  const { t, duration } = words;
  const { helper, children } = node;
  const [open, setOpen] = useState(() => hasHelperNote(helper));
  const [stopping, setStopping] = useState(false);
  const bodyId = useId();
  const out = helperOut(helper);
  const seconds = helperSeconds(helper, now);
  const result = !out && open ? helper.summary : undefined;
  return (
    <li>
      <div data-helper={helper.id} data-status={helper.status} className="flex items-start gap-1">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((value) => !value)}
          className="flex min-h-11 min-w-0 flex-1 items-start gap-2.5 py-1.5 text-start"
        >
          <span aria-hidden className="mt-0.5 grid size-4.5 shrink-0 place-items-center">
            {helper.status === "running" ? (
              <Spinner className="size-4 text-accent" />
            ) : helper.status === "queued" ? (
              <CircleDashed className="size-4 text-ink-3" />
            ) : helper.status === "done" ? (
              <Check className="size-4 text-success" />
            ) : helper.status === "failed" ? (
              <X className="size-4 text-danger" />
            ) : (
              <CircleStop className="size-4 text-ink-2" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={cn("block text-footnote font-medium", open ? "break-words" : "truncate")}
            >
              {helper.goal}
            </span>
            {result === undefined ? (
              <span
                className={cn(
                  "block text-caption",
                  open ? "break-words" : "truncate",
                  helper.status === "running" ? "text-shimmer" : "text-ink-2",
                )}
              >
                {helperDoing(helper, words)}
              </span>
            ) : null}
          </span>
          {seconds !== undefined && seconds >= 1 ? (
            <span className="mt-0.5 shrink-0 text-caption text-ink-2 tabular-nums">
              {duration(Math.floor(seconds))}
            </span>
          ) : null}
        </button>
        {out && onStop ? (
          <IconButton
            disabled={stopping}
            onClick={() => {
              setStopping(true);
              onStop(helper.id)
                .catch(() => toast.error(t("chat.helpers.stopFailed")))
                .finally(() => setStopping(false));
            }}
            label={t("chat.helpers.stop")}
            className="-me-1.5 [&_svg]:size-3.5"
          >
            <Square aria-hidden className="fill-current" />
          </IconButton>
        ) : null}
      </div>
      <div id={bodyId} className="ps-7 text-footnote empty:hidden">
        {open ? <HelperWork chat={chat} helper={helper} /> : null}
        {result ? (
          <div className="pb-2 select-text">
            {helper.status === "failed" ? (
              <p className="text-danger">{t("chat.helpers.failed")}</p>
            ) : null}
            <Markdown text={result} />
          </div>
        ) : null}
        {open ? <TellHelper chat={chat} helper={helper} /> : null}
      </div>
      {children.length > 0 ? (
        <ul className="ms-2 border-s border-line ps-4">
          {children.map((child) => (
            <HelperRow key={child.helper.id} chat={chat} node={child} now={now} onStop={onStop} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** What the helper did, as the Bot's own steps are listed; read only while its row is open. */
function HelperWork({ chat, helper }: { chat: Sender; helper: Helper }) {
  const { t } = useTranslation();
  const { botId, topic, botName } = chat;
  const { steps, more, loading, failed, gone, retry } = useHelperSteps(
    { botId, topic },
    helper,
    true,
  );
  if (loading) return <Skeleton className="my-2 h-4 w-40" />;
  if (failed)
    return (
      <div className="flex flex-wrap items-center gap-2 pb-2 text-ink-2">
        <span role="status">{t("chat.helpers.stepsFailed")}</span>
        <Button size="sm" onClick={retry}>
          {t("common.retry")}
        </Button>
      </div>
    );
  if (steps.length === 0) {
    if (gone) return <p className="pb-2 text-ink-2">{t("chat.helpers.stepsGone")}</p>;
    // One at work that has finished no step yet says what it does on its row.
    if (helperOut(helper)) return null;
    return <p className="pb-2 text-ink-2">{t("chat.helpers.noSteps")}</p>;
  }
  return (
    <div data-helper-steps={steps.length}>
      {more ? <p className="pt-1 text-ink-2">{t("chat.helpers.stepsMore")}</p> : null}
      <StepList group={{ steps, reasoning: "" }} botName={botName} />
    </div>
  );
}

/** One line to a helper at work. Words that came too late stay in the field and say so. */
function TellHelper({ chat, helper }: { chat: Sender; helper: Helper }) {
  const { t } = useTranslation();
  const { botId, topic, botName } = chat;
  const tell = useTellHelper({ botId, topic }, helper);
  const statusId = useId();
  if (!tell.open && !tell.outcome) return null;
  const said =
    tell.outcome === "taken"
      ? t("chat.helpers.told")
      : tell.outcome === "late"
        ? t("chat.helpers.tooLate", { name: botName })
        : tell.outcome === "failed"
          ? t("chat.helpers.tellFailed")
          : null;
  return (
    <form
      className="flex flex-col gap-1.5 pt-1 pb-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        tell.send();
      }}
    >
      {tell.open ? (
        <div className="flex items-end gap-2">
          <Textarea
            rows={1}
            maxLength={4000}
            value={tell.text}
            readOnly={tell.ended}
            onChange={(event) => tell.write(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              tell.send();
            }}
            aria-label={t("chat.helpers.tell")}
            aria-describedby={statusId}
            placeholder={t("chat.helpers.tell")}
            className="min-h-11 flex-1 resize-none compact:min-h-8"
          />
          {tell.ended ? null : (
            <Button type="submit" busy={tell.sending} disabled={!tell.text.trim()}>
              {t("chat.helpers.send")}
            </Button>
          )}
        </div>
      ) : null}
      <p
        id={statusId}
        role="status"
        data-helper-told={tell.outcome ?? undefined}
        className={cn("empty:hidden", tell.outcome === "taken" ? "text-ink-2" : "text-danger")}
      >
        {said}
      </p>
    </form>
  );
}
