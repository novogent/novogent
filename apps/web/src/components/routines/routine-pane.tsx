import type { Routine, RoutineResult } from "@novogent/api/schemas/routines";
import { checkLine, prettyModel } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Pencil, Play, Square, Trash2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { ModelSheet } from "@/components/model/model-sheet";
import { useNotificationChoices } from "@/components/notifications/use-choices";
import { orpc } from "@/utils/orpc";

import { useRoutineToggle, useStopRun } from "./actions";
import { EditRoutineSheet } from "./edit-routine-sheet";
import { FailingNote } from "./parts";
import { RoutineHookSection } from "./routine-hook";
import { RunHistory, RunStrip, Tile } from "./run-history";
import { useFailureText, useRoutineWords } from "./use-words";
import { NotifyChoice, ResultChoice } from "./when-fields";

// After Run now the runs are read every few seconds for this long, so the new run shows up.
const FAST_AFTER_RUN_MS = 90_000;

const sectionTitle = "mt-5.5 mb-2 text-footnote font-semibold text-ink-2 compact:text-subhead";

/**
 * One routine on a white card: its Bot, whether it is on, when it runs and what is next, how its
 * last runs went, Run now, Edit and Delete, what the Bot does, how results arrive and what it
 * thinks with, its runs, its webhook and its technical details. `named` heads the card with the
 * routine's name where no page title already says it (beside the list).
 */
export function RoutinePane({
  routine,
  named,
  onDeleted,
  className,
}: {
  routine: Routine;
  named: boolean;
  /** Where to go once the routine is deleted. */
  onDeleted: () => void;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const words = useRoutineWords();
  const failureText = useFailureText();
  const toggle = useRoutineToggle();
  const botId = routine.botId;
  const bots = useQuery(orpc.bots.list.queryOptions());
  const found = bots.data?.find((bot) => bot.id === botId);
  const botName = found?.name ?? botId;
  const hue = hueForBot(found ?? { id: botId });
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [picking, setPicking] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const delivery = useQuery({
    ...orpc.routines.choices.queryOptions({ input: { botId } }),
    enabled: choosing,
  });
  const [ranAt, setRanAt] = useState<number | null>(null);
  const [fast, setFast] = useState(false);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
  const Heading = named ? "h3" : "h2";

  useEffect(() => {
    if (ranAt === null) return;
    setFast(true);
    const timer = setTimeout(() => setFast(false), FAST_AFTER_RUN_MS);
    return () => clearTimeout(timer);
  }, [ranAt]);

  const runNow = useMutation(orpc.routines.runNow.mutationOptions());
  const stopping = useStopRun();
  const running = { botId, routineId: routine.id };
  const remove = useMutation(orpc.routines.remove.mutationOptions());
  const save = useMutation(orpc.routines.update.mutationOptions());
  const [picked, setPicked] = useState<RoutineResult | null>(null);
  const result = picked ?? routine.result;
  const choose = (next: RoutineResult) => {
    if (next === routine.result) return;
    setPicked(next);
    save.mutate(
      { botId, routineId: routine.id, result: next },
      {
        onSuccess: () => {
          toast.success(t("routines.saved"));
          refresh();
        },
        onError: (error) => toast.error(failureText(error, t("routines.saveFailed"))),
        onSettled: () => setPicked(null),
      },
    );
  };

  const started = () => {
    setRanAt(Date.now());
    refresh();
    if (routine.result === "list") {
      toast.success(t("routines.detail.started", { name: botName }), {
        action: {
          label: t("routines.runs.title"),
          onClick: () => void navigate({ to: "/routines", search: { view: "runs" } }),
        },
      });
      return;
    }
    toast.success(t("routines.detail.startedChat", { name: botName }), {
      action: {
        label: t("routines.detail.openChat"),
        onClick: () => void navigate({ to: "/bots/$botId", params: { botId } }),
      },
    });
  };
  const start = () =>
    runNow.mutate(
      { botId, routineId: routine.id },
      {
        onSuccess: started,
        onError: (error) => toast.error(failureText(error, t("routines.detail.runFailed"))),
      },
    );

  const confirmDelete = () =>
    remove.mutate(
      { botId, routineId: routine.id },
      {
        onSuccess: () => {
          setDeleting(false);
          toast.success(t("routines.remove.done"));
          onDeleted();
          refresh();
        },
        onError: (error) => toast.error(failureText(error, t("routines.remove.failed"))),
      },
    );

  const on = routine.status === "on";
  const resultName = (value: RoutineResult) =>
    value === "review"
      ? t("routines.form.result.review", { name: botName })
      : t(`routines.form.result.${value}`);
  const resultNote = (value: RoutineResult) =>
    value === "list"
      ? t("routines.form.result.listNote")
      : t(`routines.form.result.${value}Note`, { name: botName });
  const state =
    routine.status === "done"
      ? t("routines.card.done")
      : on
        ? t("routines.card.on")
        : t("routines.card.paused");
  const next = routine.running
    ? t("routines.card.running")
    : on && routine.nextRunAt !== null
      ? words.moment(routine.nextRunAt)
      : state;

  return (
    <article
      aria-label={named ? undefined : words.name(routine)}
      aria-labelledby={named ? "routine-name" : undefined}
      className={cn(
        "@container card px-5 pt-5 pb-4 compact:px-6 compact:pt-6 compact:pb-5",
        className,
      )}
    >
      <div className="flex items-center gap-3.5">
        <span className={cn("shrink-0", on ? null : "opacity-45")}>
          <BotFace botId={botId} hue={hue} size={56} />
        </span>
        <div className="min-w-0 flex-1">
          {named ? (
            <h2
              id="routine-name"
              data-routine-name
              className="font-heading text-headline text-balance break-words"
            >
              {words.name(routine)}
            </h2>
          ) : null}
          <p
            className={cn(
              "truncate",
              named ? "text-footnote text-ink-2 compact:text-subhead" : "font-heading text-title",
            )}
          >
            {found?.section ? `${botName} · ${found.section}` : botName}
          </p>
        </div>
        <span className="shrink-0 text-footnote font-medium compact:text-subhead">{state}</span>
        {routine.status === "done" ? null : (
          <Switch
            checked={on}
            label={t("routines.card.toggle", { name: words.name(routine) })}
            busy={toggle.pending(routine)}
            onCheckedChange={(value) => toggle.toggle(routine, value)}
            className="-me-1.5"
          />
        )}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2 @lg:grid-cols-[1.25fr_1fr_1fr]">
        <Tile label={t("routines.detail.schedule")} className="col-span-2 @lg:col-span-1">
          <span className="font-heading text-title">{words.schedule(routine)}</span>
        </Tile>
        <Tile label={t("routines.detail.next")}>
          <span
            className={cn(
              "font-heading text-title tabular-nums",
              routine.running ? "text-shimmer" : on ? null : "text-ink-3",
            )}
          >
            {next}
          </span>
        </Tile>
        <RunStrip routine={routine} botId={botId} fast={fast} />
      </div>

      {routine.failing && on ? (
        <FailingNote failing={routine.failing} botName={botName} className="mt-3" />
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {routine.running ? (
          <Button
            data-action="stop"
            icon={<Square fill="currentColor" strokeWidth={0} aria-hidden />}
            onClick={() => stopping.stop(running)}
            busy={stopping.pending(running)}
          >
            {stopping.pending(running) ? t("routines.detail.stopping") : t("routines.detail.stop")}
          </Button>
        ) : (
          <Button
            data-action="run"
            variant="primary"
            icon={<Play strokeWidth={2.5} aria-hidden />}
            onClick={start}
            busy={runNow.isPending}
          >
            {runNow.isPending ? t("routines.detail.starting") : t("routines.detail.runNow")}
          </Button>
        )}
        <Button
          data-action="edit"
          icon={<Pencil strokeWidth={2.25} aria-hidden />}
          onClick={() => setEditing(true)}
        >
          {t("routines.detail.edit")}
        </Button>
        <Button
          data-action="delete"
          icon={<Trash2 strokeWidth={2.25} aria-hidden />}
          onClick={() => setDeleting(true)}
        >
          {t("routines.detail.delete")}
        </Button>
      </div>

      <section aria-labelledby="routine-does">
        <Heading id="routine-does" className={sectionTitle}>
          {t("routines.detail.does", { name: botName })}
        </Heading>
        <p className="rounded-xl bg-fill-1 px-4 py-3.5 text-body leading-[1.55] whitespace-pre-wrap break-words select-text compact:text-title compact:font-normal">
          {routine.instruction}
        </p>
      </section>

      <div className={cn("mt-2 grid gap-2 @lg:grid-cols-2", save.isPending && "opacity-80")}>
        <TileButton
          action="result"
          label={t("routines.form.results")}
          value={resultName(result)}
          note={resultNote(result)}
          onClick={() => setChoosing(true)}
        />
        <TileButton
          action="model"
          label={t("routines.detail.thinksWith")}
          value={
            routine.model
              ? prettyModel(routine.model.model)
              : t("models.botsOwn", { name: botName })
          }
          note={t("routines.detail.thinking", { level: t(`models.levels.${routine.thinking}`) })}
          onClick={() => setPicking(true)}
        />
      </div>

      <section aria-labelledby="routine-runs">
        <div className="flex items-baseline justify-between gap-3">
          <Heading id="routine-runs" className={sectionTitle}>
            {t("routines.detail.runs")}
          </Heading>
          <Link
            to="/routines"
            search={{ view: "runs" }}
            className="rounded-sm text-footnote text-ink-2 hover:text-ink compact:text-subhead"
          >
            {t("routines.detail.allRuns")}
          </Link>
        </div>
        <RunHistory routine={routine} botId={botId} fast={fast} />
      </section>

      <RoutineHookSection
        botId={botId}
        routineId={routine.id}
        routineName={words.name(routine)}
        heading={Heading}
        headingClass={sectionTitle}
        onStarted={started}
      />

      <details className="mt-3 rounded-xl bg-fill-1 px-4">
        <summary className="flex min-h-11 cursor-pointer items-center text-footnote font-semibold text-ink-2 compact:text-subhead">
          {t("routines.detail.details")}
        </summary>
        <dl className="grid gap-x-3 gap-y-1 pb-3.5 text-footnote compact:text-subhead @lg:grid-cols-[10.5rem_minmax(0,1fr)] @lg:gap-y-2">
          <Detail term={t("routines.detail.hermesSchedule")}>
            <code className="font-mono">{routine.scheduleText}</code>
          </Detail>
          <Detail term={t("routines.detail.timezone")}>
            {routine.timezone ?? t("routines.detail.ownZone")}
          </Detail>
          <Detail term={t("routines.detail.resultsTo")}>
            {routine.delivery.channels.length
              ? t("routines.detail.alsoTo", {
                  result: resultName(routine.result),
                  channels: joinList(routine.delivery.channels, i18n.language),
                })
              : resultName(routine.result)}
          </Detail>
          {routine.check ? (
            <Detail term={t("routines.detail.runsFirst")}>
              {routine.check.managed ? (
                <code data-routine-check className="font-mono break-all">
                  {checkLine(routine.check)}
                </code>
              ) : (
                t("routines.detail.runsFirstOutside", { file: routine.check.file })
              )}
              {routine.check.changed ? (
                <span className="block text-danger">{t("routines.detail.runsFirstChanged")}</span>
              ) : null}
            </Detail>
          ) : null}
          {routine.watch ? (
            <Detail term={t("routines.detail.watches")}>
              <span data-routine-watch className="break-all">
                {t("routines.detail.watchesPage", { page: routine.watch })}
              </span>
            </Detail>
          ) : null}
          <Detail term={t("routines.detail.routineId")}>
            <code className="font-mono">{routine.id}</code>
          </Detail>
        </dl>
      </details>

      <Sheet open={choosing} onOpenChange={setChoosing} title={t("routines.detail.result")}>
        <div className="space-y-4 pb-2">
          <ResultChoice
            value={result}
            onChange={choose}
            botName={botName}
            review={delivery.data?.review === true}
          />
          {/* A routine that also sends to a messaging app reaches the person there; its own result
              notifications would only repeat it. */}
          {result === "review" || routine.delivery.channels.length === 0 ? (
            <RoutineNotify botId={botId} routineId={routine.id} />
          ) : null}
        </div>
      </Sheet>
      <ModelSheet
        open={picking}
        onOpenChange={setPicking}
        bot={{ id: botId, name: botName, hue }}
        routine={{ id: routine.id, model: routine.model, thinking: routine.thinking }}
      />
      <EditRoutineSheet
        routine={routine}
        botName={botName}
        open={editing}
        onOpenChange={setEditing}
      />
      <Sheet
        open={deleting}
        onOpenChange={setDeleting}
        title={t("routines.remove.title", { name: words.name(routine) })}
        description={t("routines.remove.body", { bot: botName })}
      >
        <div className="flex flex-col gap-2 pt-2">
          <Button
            data-action="confirm-delete"
            variant="danger"
            size="lg"
            onClick={confirmDelete}
            busy={remove.isPending}
          >
            {t("routines.remove.confirm")}
          </Button>
          <Button size="lg" onClick={() => setDeleting(false)}>
            {t("routines.remove.cancel")}
          </Button>
        </div>
      </Sheet>
    </article>
  );
}

/** A grey tile that opens a choice: its label, what is chosen and a line on what that means. */
function TileButton({
  action,
  label,
  value,
  note,
  onClick,
}: {
  action: string;
  label: string;
  value: string;
  note: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-action={action}
      onClick={onClick}
      className="pressable flex min-w-0 items-center gap-3 rounded-xl bg-fill-1 py-3 ps-4 pe-3.5 text-start hover:bg-fill-2"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-caption text-ink-3 compact:text-footnote">{label}</span>
        <span className="truncate text-footnote font-medium compact:text-subhead">{value}</span>
        <span className="line-clamp-2 text-caption text-ink-2 compact:text-footnote">{note}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
    </button>
  );
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-ink-2">{term}</dt>
      <dd className="mb-2 break-all text-ink @lg:mb-0">{children}</dd>
    </>
  );
}

/**
 * When the person hears about a routine's runs: only a run that needs them or fails, or every run
 * that found something. Each person chooses for themselves; the Bot's own level applies on top.
 */
function RoutineNotify({ botId, routineId }: { botId: string; routineId: string }) {
  const { t } = useTranslation();
  const choices = useNotificationChoices();
  const { data } = choices.overview;
  const pending =
    choices.pendingRoutine?.botId === botId && choices.pendingRoutine.routineId === routineId
      ? choices.pendingRoutine
      : undefined;
  const muted = pending
    ? pending.muted
    : (data?.mutedRoutines.some((each) => each.botId === botId && each.routineId === routineId) ??
      false);
  return (
    <div id="routine-notify" className={cn(!data && "pointer-events-none opacity-60")}>
      <NotifyChoice
        value={muted ? "needs" : "every"}
        onChange={(next) => choices.setRoutine(botId, routineId, next === "needs")}
      />
      <p className="mt-2 px-4 text-footnote text-ink-2">
        {choices.failed ? t("notifications.settings.failed") : t("routines.detail.notifyOnlyYou")}
      </p>
    </div>
  );
}
