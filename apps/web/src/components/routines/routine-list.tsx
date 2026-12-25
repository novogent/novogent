import type { Routine } from "@novogent/api/schemas/routines";
import { groupDays, groupRoutines, routineKey } from "@novogent/core";
import { useRoutineWait, useRoutineWords, lastRunText } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Switch } from "@novogent/ui/components/switch";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { BotFace } from "@/components/bot-face";

import type { useRoutineToggle } from "./actions";

export interface RowBot {
  name: string;
  hue: number;
}

/**
 * The routines grouped by when they next run, each group a white card of rows: the Bot's face,
 * the routine's name and how it stands, and its switch. On a phone a row also says when it runs
 * and opens the routine's page; `split`, beside the open routine, a row is one line shorter and
 * opens the routine beside the list. `link` names where a row leads.
 */
export function RoutineList({
  routines,
  botOf,
  showBot,
  split,
  current,
  link,
  toggle,
}: {
  routines: readonly Routine[];
  botOf: (id: string) => RowBot;
  /** Every Bot's routines: each row names its Bot. */
  showBot: boolean;
  split: boolean;
  /** The routine open beside the list. */
  current?: Routine | null;
  /** `page` opens the routine's own page; `all` opens it beside every Bot's routines. */
  link: "page" | "all";
  toggle: ReturnType<typeof useRoutineToggle>;
}) {
  const { t, i18n } = useTranslation();
  const { now } = useRoutineWords();
  const groups = groupRoutines(routines, now, i18n.language);
  return (
    <div className={cn("flex flex-col", split ? "gap-4.5" : "gap-4.5 compact:gap-5")}>
      {groups.map((group) => {
        const heading = `routines-group-${group.key}`;
        const days = groupDays(group, i18n.language);
        return (
          <section key={group.key} aria-labelledby={heading}>
            <div className={cn("flex items-baseline gap-2 pb-2", split ? "px-2.5" : "px-0")}>
              <h2
                id={heading}
                className="min-w-0 flex-1 truncate font-heading text-body font-medium compact:text-title"
              >
                {t(`routines.groups.${group.key}`)}
              </h2>
              {days ? (
                <span className="shrink-0 text-caption text-ink-3 tabular-nums compact:text-footnote">
                  {days}
                </span>
              ) : null}
            </div>
            <ul
              className={cn(
                "card",
                split ? "flex flex-col gap-0.5 p-1.5" : "-mx-1 py-1 compact:mx-0",
              )}
            >
              {group.routines.map((routine) => (
                <Row
                  key={routineKey(routine.botId, routine.id)}
                  routine={routine}
                  bot={botOf(routine.botId)}
                  showBot={showBot}
                  split={split}
                  current={
                    current != null && current.id === routine.id && current.botId === routine.botId
                  }
                  link={link}
                  toggle={toggle}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Row({
  routine,
  bot,
  showBot,
  split,
  current,
  link,
  toggle,
}: {
  routine: Routine;
  bot: RowBot;
  showBot: boolean;
  split: boolean;
  current: boolean;
  link: "page" | "all";
  toggle: ReturnType<typeof useRoutineToggle>;
}) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const name = words.name(routine);
  const on = routine.status === "on";
  const waits = routine.running ? undefined : routine.waits;
  const says = useRoutineWait();
  const failing = on && !routine.running && !waits ? routine.failing : null;
  // A limit passes by itself; everything else needs somebody.
  const attention = failing !== null || (waits !== undefined && waits.cause !== "limit");
  const lead = (text: string) => (showBot ? `${bot.name} · ${text}` : text);

  // What the row says under the name: running, paused, failing, or when it runs or how it went.
  let line: ReactNode;
  let tone = "text-ink-3";
  if (routine.running) {
    line = <span className="text-shimmer">{lead(t("routines.card.running"))}</span>;
  } else if (waits) {
    if (attention) tone = "text-ink";
    line = lead(says.line(waits));
  } else if (routine.status === "paused" || routine.status === "done") {
    line = lead(routine.status === "paused" ? t("routines.card.paused") : t("routines.card.done"));
  } else if (failing) {
    tone = "text-ink";
    line = lead(
      failing.kind === "delivery"
        ? t("routines.failing.delivery")
        : t("routines.failing.run", { count: failing.times }),
    );
  } else if (split) {
    line = lead(words.schedule(routine));
  } else if (routine.nextRunAt !== null) {
    line = lead(t("routines.card.next", { when: words.next(routine) }));
  } else {
    line = lead(lastRunText(routine, t, words.moment));
  }
  if (split && !attention) tone = "text-ink-2";

  // On a list of one Bot's routines its face on every row says nothing.
  const face = !showBot ? null : (
    <span className={cn("shrink-0 transition-opacity duration-200", on ? null : "opacity-45")}>
      <BotFace botId={routine.botId} hue={bot.hue} size={split ? 36 : 44} />
    </span>
  );
  const text = (
    <span className="flex min-w-0 flex-1 flex-col">
      <span
        className={cn(
          "truncate",
          split
            ? "text-body font-medium"
            : "font-heading text-subhead font-medium compact:text-title",
        )}
      >
        {name}
      </span>
      {split ? null : (
        <span className="truncate text-footnote text-ink-2 compact:text-subhead">
          {words.schedule(routine)}
        </span>
      )}
      <span
        data-failing={failing?.kind}
        data-waits={waits?.cause}
        className={cn(
          "flex min-w-0 items-center gap-1.5 text-caption tabular-nums compact:text-footnote",
          split ? null : "mt-px",
          tone,
        )}
      >
        {attention ? (
          <span
            aria-hidden
            className={cn("shrink-0 rounded-full bg-warning", split ? "size-1.5" : "size-1.75")}
          />
        ) : null}
        <span className="truncate">{line}</span>
      </span>
    </span>
  );
  const linkClass = cn(
    "flex min-w-0 flex-1 items-center gap-3 focus-visible:-outline-offset-2",
    split ? "min-h-15 rounded-xl ps-2.5 pe-1" : "py-3",
  );

  return (
    <li
      data-bot={routine.botId}
      data-routine={routine.id}
      data-current={current || undefined}
      className={cn(
        "relative flex items-center",
        split
          ? "gap-0.5 rounded-xl pe-0.5 transition-colors duration-150 hover:bg-fill-1 data-current:bg-fill-1"
          : "gap-1 ps-4 pe-1.5 not-first:before:absolute not-first:before:end-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-line",
        !split && (showBot ? "not-first:before:start-18" : "not-first:before:start-4"),
      )}
    >
      {link === "all" ? (
        <Link
          to="/routines"
          search={{ bot: routine.botId, routine: routine.id }}
          replace
          aria-current={current ? "page" : undefined}
          className={linkClass}
        >
          {face}
          {text}
        </Link>
      ) : (
        <Link
          to="/bots/$botId/routines/$routineId"
          params={{ botId: routine.botId, routineId: routine.id }}
          replace={split}
          aria-current={current ? "page" : undefined}
          className={linkClass}
        >
          {face}
          {text}
        </Link>
      )}
      {routine.status === "done" ? null : (
        <Switch
          checked={on}
          label={t("routines.card.toggle", { name })}
          busy={toggle.pending(routine)}
          onCheckedChange={(next) => toggle.toggle(routine, next)}
        />
      )}
    </li>
  );
}
