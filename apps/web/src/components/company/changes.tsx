import type { AuditEntry, AuditSubject } from "@novogent/api/schemas/company";
import {
  useChangeText,
  useRecentChanges,
  useUndoLogged,
  useGoalNumber,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { History, ScrollText } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { useSettingWords } from "@/components/bot-page/settings/known";
import { useMoney } from "@/components/company/budget";
import { rereadHandedOver } from "@/components/company/organization";
import { PersonMark } from "@/components/person-mark";
import { useRosterWords } from "@/components/roster/words";
import { useShell } from "@/components/shell/shell-context";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

export { useRecentChanges };

/** The words of a change in the log: the sentence that says who changed what, and its values. */
export function useChangeLines() {
  return useChangeText({
    botName: useBotNames(),
    money: useMoney(),
    number: useGoalNumber(),
    setting: useSettingWords().logged,
  });
}

/** Undoes a change of the log by its entry, as the superadmin. */
export function useUndoChange() {
  const { t } = useTranslation();
  return useUndoLogged((queryClient, left) => {
    rereadHandedOver(queryClient);
    toast(t("company.changes.undoneHandoverToast"), {
      description: left > 0 ? t("company.changes.undoneHandoverLeft", { count: left }) : undefined,
    });
  });
}

/** Who made a change: a person's initial, a Bot's face, or the server's mark. */
function ActorMark({ actor }: { actor: AuditEntry["actor"] }) {
  const { roster } = useShell();
  if (actor.kind === "bot" && actor.id) {
    const bot = roster.rows.find((row) => row.id === actor.id)?.bot;
    return (
      <span className="flex-none">
        <BotFace botId={actor.id} hue={bot ? hueForBot(bot) : undefined} size={32} />
      </span>
    );
  }
  if (actor.kind === "person")
    return (
      <PersonMark
        name={actor.name ?? ""}
        picture={null}
        className="size-8 flex-none bg-fill-2 text-footnote text-ink-2"
      />
    );
  return (
    <span className="flex size-8 flex-none items-center justify-center rounded-full bg-fill-2 text-ink-2">
      <ScrollText aria-hidden className="size-4" />
    </span>
  );
}

/**
 * A wide page's card of its latest changes (the policy's, the chart's): who changed what and when,
 * the latest one with its Undo for the superadmin, and the way to the whole change log. `lead`
 * is a line under the heading, such as how far the latest change reached.
 */
export function RecentChanges({
  id,
  title,
  link,
  subjects,
  lead,
  footLink = true,
}: {
  id: string;
  title: string;
  /** The words of the heading's link to the change log. */
  link?: string;
  subjects: readonly AuditSubject[];
  lead?: ReactNode;
  /** Whether the way to the change log stands under the list, in full words, not in the heading. */
  footLink?: boolean;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const lines = useChangeLines();
  const changes = useRecentChanges(subjects);
  const undo = useUndoChange();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const canUndo = access.data?.superadmin === true;
  const entries = changes.data?.entries ?? [];
  const now = Date.now();
  if (!canUndo) return null;

  return (
    <section aria-labelledby={id} className="card px-2 pt-4 pb-2" data-recent-changes={id}>
      <div className="flex items-baseline justify-between gap-3 px-3">
        <h2 id={id} className="font-heading text-body compact:text-title">
          {title}
        </h2>
        {footLink ? null : (
          <Link
            to="/settings/changes"
            className="text-footnote text-ink-2 hover:text-ink compact:text-subhead"
          >
            {link}
          </Link>
        )}
      </div>
      {lead ? (
        <p className="mx-3 mt-2 flex items-center gap-1.75 text-caption text-ink-2 compact:text-footnote">
          {lead}
        </p>
      ) : null}
      {changes.isError ? (
        <p className="mx-3 mt-2 text-caption text-ink-2 compact:text-footnote">
          {t("company.changes.loadError")}
        </p>
      ) : entries.length > 0 ? (
        <ol className="mt-1.5">
          {entries.map((entry, index) => {
            const sentence = lines.title(entry);
            const detail = lines.detail(entry);
            return (
              <li
                key={entry.id}
                id={`recent-${entry.id}`}
                className="flex min-h-14 items-center gap-3 rounded-2xl py-1.5 ps-3 pe-2"
              >
                <ActorMark actor={entry.actor} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-footnote text-pretty compact:text-subhead">{sentence}</span>
                  <span className="truncate text-caption text-ink-3 compact:text-footnote">
                    {[detail, words.time(entry.at, now)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {entry.undone ? (
                  <span className="flex-none text-caption text-ink-3 compact:text-footnote">
                    {t("company.changes.undone")}
                  </span>
                ) : index === 0 && entry.undoable && canUndo ? (
                  <Button
                    size="sm"
                    data-action="undo"
                    busy={undo.isPending && undo.variables === entry.id}
                    disabled={undo.isPending}
                    onClick={() => undo.mutate(entry.id)}
                    className="flex-none bg-fill-1"
                  >
                    {t("company.changes.undo")}
                    <span className="sr-only"> {sentence}</span>
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : changes.data ? (
        <p className="mx-3 mt-2 text-caption text-ink-2 compact:text-footnote">
          {t("company.changes.noneHere")}
        </p>
      ) : null}
      {footLink ? (
        <Link
          to="/settings/changes"
          className="mt-1 flex h-11 items-center gap-2.5 rounded-2xl px-3 text-footnote font-medium transition-colors hover:bg-fill-1 compact:text-subhead"
        >
          <History aria-hidden className="size-4.5 text-ink-2" />
          {t("company.policy.changes")}
        </Link>
      ) : null}
    </section>
  );
}
