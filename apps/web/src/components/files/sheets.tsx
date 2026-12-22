import { entryNameSchema, type FolderEntry } from "@novogent/api/schemas/files";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, fieldClass } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, CornerLeftUp, Folder } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ListSkeleton } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { nameOf, parentOf } from "./shared";

/** Asks for one name: a new folder's, or an entry's new one. `error` is the server's refusal. */
export function NameSheet({
  title,
  action,
  initial = "",
  error,
  pending,
  onOpenChange,
  onName,
}: {
  title: string;
  action: string;
  initial?: string;
  error: string | null;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onName: (name: string) => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const [name, setName] = useState(initial);
  const field = useRef<HTMLInputElement>(null);
  const valid = entryNameSchema.safeParse(name);
  useEffect(() => {
    // A rename opens with the name before its extension selected, the part one usually changes.
    const dot = initial.lastIndexOf(".");
    field.current?.focus();
    if (dot > 0) field.current?.setSelectionRange(0, dot);
  }, [initial]);
  return (
    <Sheet
      open
      onOpenChange={onOpenChange}
      title={title}
      footer={
        <Button
          type="submit"
          form={formId}
          variant="primary"
          size="lg"
          disabled={!valid.success}
          busy={pending}
        >
          {action}
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          if (valid.success) onName(valid.data);
        }}
      >
        <Field label={t("files.name")} hint={t("files.nameHint")} error={error}>
          {({ id, describedBy, invalid }) => (
            <input
              id={id}
              data-name-field
              value={name}
              maxLength={255}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => setName(event.target.value)}
              ref={field}
              className={cn(fieldClass, "h-12")}
            />
          )}
        </Field>
      </form>
    </Sheet>
  );
}

/**
 * Picks the folder entries move to, starting where the first is; a folder never goes inside
 * itself.
 */
export function MoveSheet({
  entries,
  error,
  pending,
  onOpenChange,
  onMove,
}: {
  entries: readonly FolderEntry[];
  error: string | null;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onMove: (parent: string) => void;
}) {
  const { t } = useTranslation();
  const [at, setAt] = useState(parentOf(entries[0]?.path ?? ""));
  const listing = useQuery({
    ...orpc.files.list.queryOptions({ input: { path: at } }),
    meta: { ownErrorState: true },
  });
  const moved = entries.filter((entry) => entry.folder).map((entry) => entry.path);
  const folders = (listing.data?.entries ?? []).filter(
    (entry) =>
      entry.folder &&
      !moved.some((path) => entry.path === path || entry.path.startsWith(`${path}/`)),
  );
  const here = at ? nameOf(at) : t("files.home");
  const [only] = entries;
  return (
    <Sheet
      open
      onOpenChange={onOpenChange}
      title={
        entries.length === 1 && only
          ? t("files.moveTitle", { name: only.name })
          : t("files.moveTitleMany", { count: entries.length })
      }
      footer={
        <div data-move-here>
          <Button
            variant="primary"
            size="lg"
            disabled={entries.every((entry) => parentOf(entry.path) === at)}
            busy={pending}
            onClick={() => onMove(at)}
          >
            {t("files.moveHere")}
          </Button>
        </div>
      }
    >
      <p className="px-4 pb-2 text-footnote font-semibold text-ink-2" aria-live="polite">
        {here}
      </p>
      {error ? (
        <p role="alert" className="px-4 pb-2 text-footnote text-danger">
          {error}
        </p>
      ) : null}
      {listing.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : (
        <ul data-move-folders className="card overflow-hidden">
          {at ? (
            <li className="not-first:separator-t">
              <button
                type="button"
                data-move-up
                onClick={() => setAt(parentOf(at))}
                className="flex min-h-13 w-full items-center gap-3 px-4 text-start text-body"
              >
                <CornerLeftUp aria-hidden className="size-5 text-ink-2" strokeWidth={1.85} />
                {t("files.moveUp")}
              </button>
            </li>
          ) : null}
          {folders.map((entry) => (
            <li key={entry.path} className="not-first:separator-t">
              <button
                type="button"
                data-move-into={entry.path}
                aria-label={t("files.moveInto", { name: entry.name })}
                onClick={() => setAt(entry.path)}
                className="flex min-h-13 w-full items-center gap-3 px-4 text-start text-body"
              >
                <Folder aria-hidden className="size-5 flex-none text-accent" strokeWidth={1.85} />
                <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                <ChevronRight aria-hidden className="size-4.5 text-ink-3" strokeWidth={2} />
              </button>
            </li>
          ))}
          {folders.length === 0 && !at ? (
            <li className="px-4 py-4 text-footnote text-ink-2">{t("files.noFolders")}</li>
          ) : null}
        </ul>
      )}
    </Sheet>
  );
}
