import type { FileChanges } from "@novogent/api/schemas/chat";
import { useTranslation } from "@novogent/i18n";
import { FileDiff } from "lucide-react";
import { memo } from "react";

import { ChangeRestore } from "./restore";

/** Line counts read aloud as words, shown as `+12 −3`. */
function Lines({ added, removed }: { added: number; removed: number }) {
  const { t } = useTranslation();
  return (
    <span className="shrink-0 text-footnote text-ink-2 tabular-nums">
      <span aria-hidden>{t("chat.changes.lines", { added, removed })}</span>
      <span className="sr-only">{t("chat.changes.linesSpoken", { added, removed })}</span>
    </span>
  );
}

/**
 * The files a turn's edits changed, each with the lines it added and removed; once the reply
 * `replyId` ended, the way to read and restore them.
 */
export const ChangeCard = memo(function ChangeCard({
  changes,
  replyId,
}: {
  changes: FileChanges;
  /** The finished reply's entry id; absent while it is being written. */
  replyId?: string;
}) {
  const { t } = useTranslation();
  const count = changes.files.length;
  const added = changes.files.reduce((sum, file) => sum + file.added, 0);
  const removed = changes.files.reduce((sum, file) => sum + file.removed, 0);
  return (
    <section aria-label={t("chat.changes.title", { count })} data-changes className="card p-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-subhead font-semibold">{t("chat.changes.title", { count })}</h3>
        <Lines added={added} removed={removed} />
      </div>
      <ul className="flex flex-col gap-1.5">
        {changes.files.map((file) => {
          const cut = file.path.lastIndexOf("/");
          const folder = cut > 0 ? file.path.slice(0, cut) : "";
          return (
            <li key={file.path} className="flex items-center gap-2.5 text-subhead">
              <FileDiff aria-hidden className="size-4 shrink-0 text-ink-2" />
              <span dir="ltr" title={file.path} className="min-w-0 flex-1 truncate text-start">
                {file.path.slice(cut + 1)}
                {folder ? <span className="text-ink-2"> {folder}</span> : null}
              </span>
              <Lines added={file.added} removed={file.removed} />
            </li>
          );
        })}
      </ul>
      {changes.more ? (
        <p className="mt-2 text-footnote text-ink-2">{t("chat.changes.more")}</p>
      ) : null}
      {replyId ? <ChangeRestore replyId={replyId} /> : null}
    </section>
  );
});
