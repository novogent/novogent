import { helperOut, helperSeconds, helperTree, type Helper, type HelperNode } from "@novogent/core";
import { helperDoing, useChatWords, useNow } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { Check, ChevronDown, CircleDashed, CircleStop, Square, Users, X } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { botBubble } from "./bubbles";
import { Markdown } from "./markdown";

type Stop = (id: string) => Promise<void>;

/**
 * The helpers a Bot sent off, as one card: how many are back, and under it each one's task, what it
 * does now or came back with, and its time. The ones a helper sent off itself stand under it.
 */
export function HelperCards({ helpers, onStop }: { helpers: Helper[]; onStop: Stop }) {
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
      {open ? <HelperList id={listId} helpers={helpers} onStop={onStop} /> : null}
    </section>
  );
}

/** The line that says the helpers came back; it opens what each one brought. */
export function HelpersBack({ helpers, dimmed }: { helpers: Helper[]; dimmed: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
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
          <HelperList id={listId} helpers={helpers} />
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

function HelperList({ id, helpers, onStop }: { id: string; helpers: Helper[]; onStop?: Stop }) {
  const { t } = useTranslation();
  const now = useNow(helpers.some((helper) => helper.status === "running"));
  return (
    <ul id={id} aria-label={t("chat.helpers.title")} className="flex flex-col pb-1">
      {helperTree(helpers).map((node) => (
        <HelperRow key={node.helper.id} node={node} now={now} onStop={onStop} />
      ))}
    </ul>
  );
}

function HelperRow({ node, now, onStop }: { node: HelperNode; now: number; onStop?: Stop }) {
  const words = useChatWords();
  const { t, duration } = words;
  const { helper, children } = node;
  const [open, setOpen] = useState(false);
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
        {result ? (
          <div className="pb-2 select-text">
            {helper.status === "failed" ? (
              <p className="text-danger">{t("chat.helpers.failed")}</p>
            ) : null}
            <Markdown text={result} />
          </div>
        ) : null}
      </div>
      {children.length > 0 ? (
        <ul className="ms-2 border-s border-line ps-4">
          {children.map((child) => (
            <HelperRow key={child.helper.id} node={child} now={now} onStop={onStop} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
