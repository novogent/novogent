import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { errorCode } from "../voice/problems.ts";
import { useApi } from "./api.ts";
import { useUnsaved } from "./unsaved.ts";

const encoder = new TextEncoder();

/**
 * A group's notes and the change being written. `live` is the text the group's stream carries, so a
 * change by somebody else is read as it lands. A save goes on the text it was written on: once that
 * changed, what the person typed stays and `newer` offers both.
 */
export function useGroupNotes(groupId: string, live: string | undefined) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const options = orpc.groups.notes.queryOptions({ input: { groupId } });
  const read = useQuery({ ...options, meta: { ownErrorState: true } });
  const { refetch } = read;
  const seen = useRef(live);
  useEffect(() => {
    if (live === undefined || seen.current === live) return;
    const first = seen.current === undefined;
    seen.current = live;
    if (!first) void refetch();
  }, [live, refetch]);

  /** What the person typed, on the version they began with; null while they only read. */
  const [draft, setDraft] = useUnsaved<{ text: string; version: string }>(`group-notes/${groupId}`);
  const notes = read.data;

  const undo = useMutation({
    mutationFn: (version: string) => client.groups.undoNotes({ groupId, version }),
    onSuccess: (back) => {
      queryClient.setQueryData(options.queryKey, back);
      tell({ tone: "success", text: t("groups.page.undone") });
    },
    onError: () => {
      void refetch();
      tell({ tone: "error", text: t("groups.page.undoFailed") });
    },
  });
  const save = useMutation({
    mutationFn: (input: { text: string; version: string }) =>
      client.groups.saveNotes({ groupId, ...input }),
    onSuccess: (saved) => {
      queryClient.setQueryData(options.queryKey, saved);
      setDraft(null);
      tell({
        tone: "success",
        text: t("groups.page.saved"),
        action: { label: t("groups.page.undo"), onPress: () => undo.mutate(saved.version) },
      });
    },
    onError: (error) => {
      if (errorCode(error) === "CONFLICT") void refetch();
    },
  });

  const size = draft ? encoder.encode(draft.text.trim()).length : (notes?.size ?? 0);
  const max = notes?.max ?? 1;
  return {
    read,
    notes,
    draft: draft?.text ?? null,
    /** Opens the editor with the text as it stands, or with `start` where there is none. */
    edit: (start = "") => {
      if (notes) setDraft({ text: notes.text || start, version: notes.version });
    },
    type: (text: string) => setDraft((now) => now && { ...now, text }),
    cancel: () => {
      save.reset();
      setDraft(null);
    },
    save: () => {
      if (draft) save.mutate(draft);
    },
    saving: save.isPending,
    /** The notes changed under what the person typed. */
    newer: draft !== null && notes !== undefined && draft.version !== notes.version,
    /** Goes on with the person's own text, over the newer one. */
    keepMine: () => {
      save.reset();
      if (notes) setDraft((now) => now && { ...now, version: notes.version });
    },
    /** Drops what the person typed for the newer text. */
    showNewer: () => {
      save.reset();
      setDraft(notes ? { text: notes.text, version: notes.version } : null);
    },
    failed: save.isError && errorCode(save.error) !== "CONFLICT",
    /** How full the page is, 0 to 1 and above once the text does not fit. */
    share: size / max,
    undo: () => {
      if (notes) undo.mutate(notes.version);
    },
    undoing: undo.isPending,
  };
}
export type GroupNotesView = ReturnType<typeof useGroupNotes>;
