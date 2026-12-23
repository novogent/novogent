import type { ListedRun } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Play, Square, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { Markdown } from "@/components/chat/markdown";
import { useChatWords } from "@/components/chat/words";
import { orpc } from "@/utils/orpc";

import { useStopRun } from "./actions";
import { useFailureText, useRoutineWords } from "./use-words";

/** Starts a run's routine again, with a toast either way; the lists read again once it started. */
export function useRunAgain() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const mutation = useMutation(orpc.routines.runNow.mutationOptions());
  return {
    pending: (run: Pick<ListedRun, "botId" | "routineId">) =>
      mutation.isPending &&
      mutation.variables?.botId === run.botId &&
      mutation.variables.routineId === run.routineId,
    start: (run: Pick<ListedRun, "botId" | "routineId">) =>
      mutation.mutate(
        { botId: run.botId, routineId: run.routineId },
        {
          onSuccess: () => {
            toast.success(t("chat.run.started"));
            void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
          },
          onError: (error) => toast.error(failureText(error, t("chat.run.startFailed"))),
        },
      ),
  };
}

/** The decisions a run brought that nobody has answered yet. */
export const waitingOn = (run: Pick<ListedRun, "decisions"> | undefined) =>
  run?.decisions.filter((decision) => decision.pending).length ?? 0;

/**
 * One routine run read in full, in the chat's side panel or over the list of runs: when it ran and
 * how long it took, what it waits on the person for, its whole result as the Bot wrote it, and the
 * way to run it again or open its routine. `text` stands in for the result of a run the chat holds
 * a result of but the list of runs no longer reaches.
 */
export function RunDetail({
  name,
  at,
  text,
  run,
  botName,
  heading = true,
  className,
}: {
  name: string;
  at: number | null;
  text: string | null;
  run: ListedRun | undefined;
  botName: string;
  /** False where the routine's name already heads what holds it, such as a sheet's title. */
  heading?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const { duration } = useChatWords();
  const again = useRunAgain();
  const stopping = useStopRun();
  const when = run ? (run.endedAt ?? run.startedAt) : at;
  const took =
    run?.startedAt != null && run.endedAt != null && run.endedAt > run.startedAt
      ? t("chat.run.took", { duration: duration((run.endedAt - run.startedAt) / 1000) })
      : null;
  const output = run?.output ?? text;
  return (
    <article
      {...(heading ? { "aria-labelledby": "run-detail-title" } : { "aria-label": name })}
      className={cn("space-y-5", className)}
    >
      <header className="space-y-1">
        {heading ? (
          <h2 id="run-detail-title" className="text-title font-semibold text-balance">
            {name}
          </h2>
        ) : null}
        <p className="text-footnote text-ink-2 tabular-nums">
          {when !== null ? t("chat.run.meta", { bot: botName, when: words.moment(when) }) : botName}
          {took ? ` · ${took}` : null}
        </p>
      </header>

      {run?.outcome === "failed" ? (
        <p className="flex gap-2 rounded-lg bg-danger-soft px-3.5 py-3 text-subhead">
          <TriangleAlert
            className="mt-0.5 size-4 flex-none text-danger"
            strokeWidth={2.25}
            aria-hidden
          />
          <span>
            <span className="block font-medium">{t("chat.run.failed")}</span>
            {run.reason ? (
              <span className="block text-footnote text-ink-2">
                {t("chat.run.reason", { reason: run.reason })}
              </span>
            ) : null}
          </span>
        </p>
      ) : null}

      {run && run.decisions.length > 0 ? (
        <section aria-labelledby="run-detail-waiting" className="space-y-2">
          <h3 id="run-detail-waiting" className="text-footnote font-semibold text-ink-2">
            {t("chat.run.waiting")}
          </h3>
          <ul className="card overflow-hidden">
            {run.decisions.map((decision) => (
              <li key={decision.id} className="not-first:separator-t">
                <Link
                  to="/company/decisions/$decisionId"
                  params={{ decisionId: decision.id }}
                  className="flex min-h-12 items-center gap-3 px-4 py-2.5 hover:bg-fill-1"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 flex-none rounded-full",
                      decision.pending ? "bg-warning" : "bg-fill-3",
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-subhead font-medium">
                      {decision.title || t("chat.run.untitled")}
                    </span>
                    {decision.pending ? null : (
                      <span className="block text-footnote text-ink-2">
                        {t("chat.run.decided")}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="size-4 flex-none text-ink-3" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="run-detail-result" className="space-y-2">
        <h3 id="run-detail-result" className="text-footnote font-semibold text-ink-2">
          {t("chat.run.result")}
        </h3>
        {output ? (
          <div className="text-subhead break-words">
            <Markdown text={output} at={when} />
          </div>
        ) : run?.outcome === "quiet" ? (
          <p className="text-subhead text-ink-2">{t("routines.runs.quietLine")}</p>
        ) : run ? (
          <p className="text-subhead text-ink-2">{t("chat.run.noResult")}</p>
        ) : (
          <p className="text-subhead text-ink-2">{t("chat.run.gone")}</p>
        )}
      </section>

      {run ? (
        <div className="flex flex-wrap gap-2 hairline-t pt-4">
          {run.outcome === "running" ? (
            <Button
              data-action="stop"
              size="sm"
              icon={<Square fill="currentColor" strokeWidth={0} aria-hidden />}
              busy={stopping.pending(run)}
              onClick={() => stopping.stop(run)}
            >
              {t("routines.detail.stop")}
            </Button>
          ) : (
            <Button
              data-action="run-again"
              size="sm"
              icon={<Play strokeWidth={2.5} aria-hidden />}
              busy={again.pending(run)}
              onClick={() => again.start(run)}
            >
              {t("chat.run.runAgain")}
            </Button>
          )}
          <Link
            to="/bots/$botId/routines/$routineId"
            params={{ botId: run.botId, routineId: run.routineId }}
            className={buttonVariants({ size: "sm" })}
          >
            {t("chat.run.openRoutine")}
          </Link>
        </div>
      ) : null}
    </article>
  );
}
