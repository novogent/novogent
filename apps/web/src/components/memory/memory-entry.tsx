import type { MemoryEntry, MemoryOverview } from "@novogent/api/schemas/memory";
import { roomAfterEdit } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { Check, CircleAlert, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { client } from "@/utils/orpc";

import { useEditField } from "./use-edit-field";

type SaveProblem = "failed" | "changed" | "full" | null;

interface MemoryEntryCardProps {
  botId: string;
  name: string;
  entry: MemoryEntry;
  overview: MemoryOverview;
  editing: boolean;
  /** This entry's text just landed from an edit: it takes focus and shows a quiet tick. */
  landed: boolean;
  finePointer: boolean;
  onEdit: () => void;
  /** Leaves the editor with the saved text, or null when nothing was saved. */
  onDone: (saved: string | null) => void;
  onForget: () => void;
  /** Throws the edit away and shows the list as Hermes has it now. */
  onShowLatest: () => void;
}

/** One thing the Bot remembers: read it, change it in place, or forget it. */
export function MemoryEntryCard(props: MemoryEntryCardProps) {
  const { t } = useTranslation();
  const { entry, editing, landed, finePointer, onEdit, onForget } = props;
  const viewRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(editing);

  // Focus comes back to the entry when its editor closes, so the keyboard keeps its place. A
  // saved edit gives the entry a new id, so its new card takes focus as it lands instead.
  useEffect(() => {
    if ((wasEditing.current && !editing) || landed) viewRef.current?.focus();
    wasEditing.current = editing;
  }, [editing, landed]);

  if (editing) {
    return (
      <li className="card ring-2 ring-focus-ring ring-inset">
        <Editor {...props} />
      </li>
    );
  }

  return (
    <li className="group relative card">
      <button
        ref={viewRef}
        type="button"
        onClick={onEdit}
        data-memory-entry
        className="block min-h-12 w-full rounded-xl py-3 ps-4 pe-13 text-start text-body whitespace-pre-wrap text-ink [overflow-wrap:anywhere] transition-colors duration-150 active:bg-fill-2 [@media(hover:hover)]:hover:bg-fill-2"
      >
        {entry.text}
      </button>
      {landed ? (
        <span
          role="status"
          className="pointer-events-none absolute end-3.5 top-3 grid size-5 animate-fade place-items-center rounded-full bg-success text-accent-ink"
        >
          <Check className="size-3" strokeWidth={3} aria-hidden />
          <span className="sr-only">{t("memory.saved")}</span>
        </span>
      ) : (
        <IconButton
          size="md"
          onClick={onForget}
          data-forget
          label={t("memory.forget")}
          className={cn(
            "absolute end-1 top-1 text-ink-3",
            finePointer &&
              "opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100",
          )}
        >
          <X strokeWidth={2} aria-hidden />
        </IconButton>
      )}
    </li>
  );
}

function Editor({
  botId,
  name,
  entry,
  overview,
  finePointer,
  onDone,
  onShowLatest,
}: MemoryEntryCardProps) {
  const { t } = useTranslation();
  const [text, setText] = useState(entry.text);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<SaveProblem>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const room = roomAfterEdit(overview, entry, text);
  const empty = text.trim().length === 0;

  useEditField(ref, text);

  const save = async () => {
    if (saving || empty || !room.fits) return;
    if (text.trim() === entry.text) return onDone(null);
    setSaving(true);
    setProblem(null);
    try {
      await client.memory.edit({ botId, id: entry.id, text });
      onDone(text.trim());
    } catch (error) {
      setProblem(
        error instanceof ORPCError && error.code === "MEMORY_CHANGED"
          ? "changed"
          : error instanceof ORPCError && error.code === "MEMORY_FULL"
            ? "full"
            : "failed",
      );
      setSaving(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      // Escape leaves the edit, not the page.
      event.preventDefault();
      event.stopPropagation();
      if (!saving) onDone(null);
      return;
    }
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    const submit = finePointer ? !event.shiftKey : event.metaKey || event.ctrlKey;
    if (!submit) return;
    event.preventDefault();
    void save();
  };

  const notice =
    problem === "changed"
      ? t("memory.changed", { name })
      : problem === "failed"
        ? t("memory.saveFailed")
        : !room.fits
          ? t("memory.over", { count: room.over, name })
          : problem === "full"
            ? t("memory.tooLong", { name })
            : null;

  return (
    <form
      className="px-4 pt-3 pb-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label className="sr-only" htmlFor={`memory-${entry.id}`}>
        {t("memory.editLabel")}
      </label>
      <textarea
        id={`memory-${entry.id}`}
        ref={ref}
        rows={1}
        value={text}
        disabled={saving}
        aria-invalid={notice !== null || undefined}
        aria-describedby={notice ? `memory-${entry.id}-notice` : undefined}
        onChange={(event) => {
          setText(event.target.value);
          if (problem === "full" || problem === "failed") setProblem(null);
        }}
        onKeyDown={onKeyDown}
        className="block w-full resize-none bg-transparent text-body text-ink outline-none [overflow-wrap:anywhere] disabled:opacity-60"
      />
      {notice ? (
        <p
          id={`memory-${entry.id}-notice`}
          role="alert"
          className="mt-2 flex gap-1.5 text-footnote text-pretty text-ink"
        >
          <CircleAlert className="mt-px size-4 shrink-0 text-danger" aria-hidden />
          {notice}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {problem === "changed" ? (
          <Button variant="accent" onClick={onShowLatest} className="me-auto">
            {t("memory.showLatest")}
          </Button>
        ) : null}
        <Button variant="quiet" onClick={() => onDone(null)} disabled={saving}>
          {t("memory.cancel")}
        </Button>
        <Button
          type="submit"
          variant="primary"
          disabled={empty || !room.fits || problem === "changed"}
          busy={saving}
        >
          {saving ? t("memory.saving") : t("memory.save")}
        </Button>
      </div>
    </form>
  );
}
