import type { Matter } from "@novogent/api/schemas/following";
import {
  useFollowing,
  useMatterActions,
  useMatterHistory,
  useMatterWords,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronDown, Pause, Play, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";

type Words = ReturnType<typeof useMatterWords>;

/** What a Bot looks after between chats, one card for each matter, and what ended lately. */
export function FollowingScreen({
  botId,
  matter,
}: {
  botId: string;
  /** The one that is open at first. */
  matter: string | undefined;
}) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const { query, open, over, partial } = useFollowing(botId);
  const words = useMatterWords(name);
  const list = (matters: readonly Matter[]) => (
    <ul className="space-y-2">
      {matters.map((each) => (
        <MatterCard
          key={each.key}
          botId={botId}
          name={name}
          matter={each}
          words={words}
          start={each.key === matter}
        />
      ))}
    </ul>
  );
  return (
    <BotSubpage botId={botId} title={t("following.title")} intro={t("following.intro", { name })}>
      {query.isPending ? (
        <ListSkeleton rows={4} />
      ) : query.isError && open.length + over.length === 0 ? (
        <LoadError
          botId={botId}
          message={t("following.loadFailed", { name })}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <div id="following" className="space-y-6">
          {partial ? <Notice role="status">{t("following.partial", { name })}</Notice> : null}
          {open.length > 0 ? (
            <Section title={t("following.now")}>{list(open)}</Section>
          ) : (
            <EmptyState id="following-empty">{t("following.empty", { name })}</EmptyState>
          )}
          {over.length > 0 ? <Section title={t("following.over")}>{list(over)}</Section> : null}
        </div>
      )}
    </BotSubpage>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-1.5">
      <h2 id={id} className="px-1 text-footnote font-medium text-ink-2">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** One matter: its newest word, and opened, what it waits for and what changed, by date. */
function MatterCard({
  botId,
  name,
  matter,
  words,
  start,
}: {
  botId: string;
  name: string;
  matter: Matter;
  words: Words;
  start: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(start);
  const [ending, setEnding] = useState(false);
  const body = useId();
  const act = useMatterActions(botId, matter);
  const title = words.title(matter);
  const notes = words.notes(matter);
  const { end } = act;
  return (
    <li data-matter={matter.key} data-over={matter.over ?? undefined} className="card">
      <div className="flex items-start gap-1 pe-2">
        <button
          type="button"
          data-action="open-matter"
          aria-expanded={open}
          aria-controls={body}
          onClick={() => setOpen(!open)}
          className="flex min-h-14 min-w-0 flex-1 items-start gap-2 rounded-[inherit] px-3.5 py-3 text-start"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-subhead font-medium text-pretty break-words compact:text-body">
              {title}
            </span>
            <span
              data-state
              className="mt-0.5 line-clamp-2 text-footnote break-words text-ink-2 compact:text-subhead"
            >
              {words.state(matter)}
            </span>
            {[...notes, ...words.looks(matter)].map((line) => (
              <span key={line} className="mt-0.5 block text-footnote text-pretty text-ink-2">
                {line}
              </span>
            ))}
            <span className="mt-0.5 block text-caption text-ink-3 tabular-nums">
              {words.at(matter)}
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "mt-1 size-4 flex-none text-ink-3 transition-transform duration-200 motion-reduce:transition-none",
              open && "rotate-180",
            )}
            strokeWidth={2}
          />
        </button>
        {act.pause ? (
          <IconButton
            data-action="pause-matter"
            label={t("following.pause", { title })}
            disabled={act.busy}
            onClick={act.pause}
            className="mt-1.5"
          >
            <Pause aria-hidden strokeWidth={1.85} />
          </IconButton>
        ) : act.resume ? (
          <IconButton
            data-action="resume-matter"
            label={t("following.resume", { title })}
            disabled={act.busy}
            onClick={act.resume}
            className="mt-1.5"
          >
            <Play aria-hidden strokeWidth={1.85} />
          </IconButton>
        ) : null}
        {end && matter.over !== "done" ? (
          <IconButton
            data-action="end-matter"
            label={t("following.end", { title })}
            disabled={act.busy}
            onClick={() => (end.asks ? setEnding(true) : end.run())}
            className="mt-1.5"
          >
            <X aria-hidden strokeWidth={1.85} />
          </IconButton>
        ) : null}
      </div>
      <div id={body} hidden={!open} className="space-y-4 px-3.5 pb-3.5">
        {open ? <MatterBody botId={botId} matter={matter} words={words} /> : null}
      </div>
      <Sheet
        open={ending}
        onOpenChange={setEnding}
        title={t("following.endTitle", { title })}
        description={t("following.endBody", { name })}
      >
        <div className="flex flex-col gap-2 pt-2">
          <Button
            data-action="confirm-end"
            variant="danger"
            size="lg"
            busy={act.busy}
            onClick={() => {
              setEnding(false);
              end?.run();
            }}
          >
            {t("following.endConfirm")}
          </Button>
          <Button size="lg" onClick={() => setEnding(false)}>
            {t("following.endCancel")}
          </Button>
        </div>
      </Sheet>
    </li>
  );
}

const heading = "text-footnote font-medium text-ink-2";

function MatterBody({ botId, matter, words }: { botId: string; matter: Matter; words: Words }) {
  const { t } = useTranslation();
  const { query, entries } = useMatterHistory(botId, matter, true);
  const waits = words.waitsFor(matter);
  return (
    <>
      {waits.length > 0 ? (
        <div>
          <h3 className={heading}>{t("following.waitsFor")}</h3>
          <ul data-waits-for>
            {waits.map((line) => (
              <li key={line} className="mt-1 text-subhead text-pretty break-words">
                {line}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div>
        <h3 className={heading}>{t("following.history")}</h3>
        {query.isPending ? (
          <p className="mt-1 text-footnote text-ink-2">{t("common.loading")}</p>
        ) : query.isError && entries.length === 0 ? (
          <div role="alert" className="mt-1 flex flex-wrap items-center gap-3">
            <p className="text-footnote text-ink-2">{t("following.historyFailed")}</p>
            <Button size="sm" onClick={() => void query.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : entries.length === 0 ? (
          <p className="mt-1 text-footnote text-ink-2">{t("following.historyEmpty")}</p>
        ) : (
          <ol className="mt-1 space-y-2">
            {entries.map(({ key, kind, time, text }) => (
              <li key={key} data-entry={kind}>
                <span className="block text-caption text-ink-3 tabular-nums">{time}</span>
                <span className="line-clamp-4 text-subhead text-pretty break-words">{text}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="flex flex-col items-start">
        {matter.cards.map(({ id, title }) => (
          <Source key={id} to="/board/$cardId" params={{ cardId: id }}>
            {t("following.openTask", { title })}
          </Source>
        ))}
        {matter.routines.map((routine) => (
          <Source
            key={routine.id}
            to="/bots/$botId/routines/$routineId"
            params={{ botId, routineId: routine.id }}
          >
            {t("following.openRoutine", { title: words.routineName(routine) })}
          </Source>
        ))}
        {matter.waits.map(({ id, topic }) => (
          <Source
            key={id}
            to="/bots/$botId"
            params={{ botId }}
            search={topic === null ? {} : { topic }}
          >
            {t("following.openChat")}
          </Source>
        ))}
      </div>
    </>
  );
}

/** A way to what a matter is made of. */
function Source({
  children,
  ...link
}: Pick<LinkProps, "to" | "params" | "search"> & { children: ReactNode }) {
  return (
    <Link
      {...link}
      className="flex min-h-11 items-center text-footnote break-words text-ink-2 underline-offset-2 hover:text-ink hover:underline compact:min-h-8"
    >
      {children}
    </Link>
  );
}
