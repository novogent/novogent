import { useGroupNotes, type LabelledMember } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { fieldClass } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { cn } from "@novogent/ui/lib/utils";
import { PencilLine } from "lucide-react";

import { Markdown } from "@/components/chat/markdown";
import { VersionNote } from "@/components/files/version-line";
import { useRosterWords } from "@/components/roster/words";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";

export type RoomView = "messages" | "notes";

/** From how full the page is on it says so, and how to make room. */
const NEARLY_FULL = 0.8;

/** Messages or notes, the two sides of a group. */
export function RoomViews({
  value,
  onChange,
  className,
}: {
  value: RoomView;
  onChange: (view: RoomView) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const options = (["messages", "notes"] as const).map((view) => ({
    value: view,
    label: t(`groups.view.${view}`),
    name: t(`groups.view.${view}`),
  }));
  return (
    <Segmented
      legend={t("groups.view.legend")}
      look="view"
      value={value}
      options={options}
      onChange={onChange}
      {...(className ? { className } : {})}
    />
  );
}

/** The group's one page of notes: what it is about, what is decided and what is open. */
export function NotesPage({
  groupId,
  live,
  speakers,
}: {
  groupId: string;
  live: string | undefined;
  speakers: readonly Pick<LabelledMember, "id" | "name">[];
}) {
  const { t, i18n } = useTranslation();
  const words = useRosterWords();
  const page = useGroupNotes(groupId, live);
  const { notes, draft, share } = page;

  if (!notes)
    return page.read.isError ? (
      <LoadError message={t("groups.page.failed")} onRetry={() => void page.read.refetch()} />
    ) : (
      <ListSkeleton label={t("common.loading")} rows={4} />
    );

  const { change } = notes;
  const by =
    change?.kind === "bot" ? speakers.find(({ id }) => id === change.id)?.name : change?.name;
  const full = new Intl.NumberFormat(i18n.language, { style: "percent" }).format(share);
  const room = (
    <p
      data-notes-full={share > 1 ? "over" : share >= NEARLY_FULL ? "near" : "room"}
      className={cn("text-footnote", share > 1 ? "text-danger" : "text-ink-2")}
    >
      {t("groups.page.full", { share: full })}
      {share >= NEARLY_FULL ? ` · ${t("groups.page.fullHint")}` : null}
    </p>
  );

  if (draft !== null)
    return (
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          page.save();
        }}
      >
        {page.newer ? (
          <VersionNote
            kind="editing"
            actions={
              <>
                <Button size="sm" data-action="show-newer" onClick={page.showNewer}>
                  {t("groups.page.showNewer")}
                </Button>
                <Button size="sm" variant="quiet" data-action="keep-mine" onClick={page.keepMine}>
                  {t("groups.page.keepMine")}
                </Button>
              </>
            }
          >
            {t("groups.page.newer")}
          </VersionNote>
        ) : null}
        <label htmlFor="group-notes-editor" className="sr-only">
          {t("groups.page.editor")}
        </label>
        <textarea
          id="group-notes-editor"
          value={draft}
          onChange={(event) => page.type(event.target.value)}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- the person pressed Edit to type here
          autoFocus
          className={cn(fieldClass, "min-h-[50dvh] resize-y py-3")}
        />
        {room}
        {share > 1 || page.failed ? (
          <p role="alert" className="text-footnote text-danger">
            {share > 1 ? t("groups.page.tooLong") : t("groups.page.saveFailed")}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="primary"
            data-action="save-notes"
            disabled={share > 1 || page.newer || draft.trim() === notes.text}
            busy={page.saving}
          >
            {t(page.saving ? "groups.page.saving" : "groups.page.save")}
          </Button>
          <Button onClick={page.cancel}>{t("groups.page.cancel")}</Button>
        </div>
      </form>
    );

  if (!notes.text)
    return (
      <EmptyState
        title={t("groups.page.emptyTitle")}
        action={
          <span className="flex flex-wrap justify-center gap-2">
            <Button
              variant="primary"
              data-action="edit-notes"
              onClick={() => page.edit(t("groups.page.template"))}
            >
              {t("groups.page.start")}
            </Button>
            {change ? (
              <Button data-action="undo-notes" busy={page.undoing} onClick={page.undo}>
                {t("groups.page.undo")}
              </Button>
            ) : null}
          </span>
        }
      >
        {t("groups.page.emptyBody")}
      </EmptyState>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-1">
        <div className="min-w-0 flex-1 basis-48">
          {change ? (
            <p data-notes-by={change.id ?? ""} className="text-footnote text-ink-2">
              {t(change.undid ? "groups.page.undidBy" : "groups.page.changedBy", {
                name: by || t("groups.page.someone"),
                when: words.time(change.at, Date.now()),
              })}
            </p>
          ) : null}
          {room}
        </div>
        {change ? (
          <Button data-action="undo-notes" busy={page.undoing} onClick={page.undo}>
            {t("groups.page.undo")}
          </Button>
        ) : null}
        <Button
          data-action="edit-notes"
          icon={<PencilLine aria-hidden />}
          onClick={() => page.edit()}
        >
          {t("groups.page.edit")}
        </Button>
      </div>
      <article data-group-notes className="card px-5 py-4 select-text">
        <Markdown text={notes.text} />
      </article>
    </div>
  );
}
