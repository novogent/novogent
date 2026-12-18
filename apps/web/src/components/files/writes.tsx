import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { client, orpc } from "@/utils/orpc";

import type { Editing } from "./entries";
import { MoveSheet, NameSheet } from "./sheets";
import { errorCode, joinPath, nameOf, parentOf } from "./shared";

/** The refusal of a write, in the person's words. */
export function useRefusal() {
  const { t } = useTranslation();
  return (error: unknown) => {
    const code = errorCode(error);
    if (code === "CONFLICT") return t("files.taken");
    if (code === "FORBIDDEN" || code === "BAD_REQUEST") return t("files.notAllowed");
    return t("files.failed");
  };
}

/** The writes of a folder (make, rename, move, delete with undo), each read again when done. */
export function useFolderWrites() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: orpc.files.key() });
  const refusal = useRefusal();
  const restore = useMutation(orpc.files.restore.mutationOptions({ onSettled: refresh }));
  const remove = useMutation(
    orpc.files.remove.mutationOptions({
      onSuccess: ({ undo }, input) => {
        const name = nameOf(input.path);
        toast.success(t("files.deleted", { name }), {
          action: {
            label: t("files.undo"),
            onClick: () =>
              restore.mutate(
                { undo },
                {
                  onSuccess: (entry) => toast.success(t("files.restored", { name: entry.name })),
                  onError: (error) => toast.error(refusal(error)),
                },
              ),
          },
        });
      },
      onError: (error) => toast.error(refusal(error)),
      onSettled: refresh,
    }),
  );
  const makeFolder = useMutation(orpc.files.makeFolder.mutationOptions({ onSettled: refresh }));
  const move = useMutation(orpc.files.move.mutationOptions({ onSettled: refresh }));
  // One entry after another, so a refusal names the entry it stopped at and the rest stay put.
  const moveMany = useMutation({
    mutationFn: async ({ paths, parent }: { paths: readonly string[]; parent: string }) => {
      for (const path of paths) {
        if (parentOf(path) === parent || parent === path || parent.startsWith(`${path}/`)) continue;
        await client.files
          .move({ from: path, to: joinPath(parent, nameOf(path)) })
          .catch((error: unknown) => {
            throw Object.assign(new Error("not moved"), { path, reason: refusal(error) });
          });
      }
    },
    onSettled: refresh,
  });
  const restoreMany = useMutation({
    mutationFn: (undos: readonly string[]) =>
      Promise.all(undos.map((undo) => client.files.restore({ undo }))),
    onSuccess: (entries) => toast.success(t("files.restoredMany", { count: entries.length })),
    onError: (error) => toast.error(refusal(error)),
    onSettled: refresh,
  });
  // Every entry it can, each with its undo, so one refusal neither stops the rest nor loses the
  // undo of those already gone.
  const removeMany = useMutation({
    mutationFn: async (paths: readonly string[]) => {
      const outcome: { undos: string[]; failed: { path: string; reason: string } | null } = {
        undos: [],
        failed: null,
      };
      for (const path of paths)
        await client.files.remove({ path }).then(
          ({ undo }) => void outcome.undos.push(undo),
          (error: unknown) => {
            outcome.failed ??= { path, reason: refusal(error) };
          },
        );
      return outcome;
    },
    onSuccess: ({ undos, failed }) => {
      if (undos.length)
        toast.success(t("files.deletedMany", { count: undos.length }), {
          action: { label: t("files.undo"), onClick: () => restoreMany.mutate(undos) },
        });
      if (failed)
        toast.error(t("files.notDeleted", { name: nameOf(failed.path), reason: failed.reason }));
    },
    onSettled: refresh,
  });
  return { remove, makeFolder, move, moveMany, removeMany };
}

/** Where a refused move stopped, in the person's words. */
export function notMoved(error: unknown): { path: string; reason: string } | null {
  return typeof error === "object" && error && "path" in error && "reason" in error
    ? { path: String(error.path), reason: String(error.reason) }
    : null;
}

/**
 * The sheet of the write a person started from a folder's list: a new folder in `path`, a rename or
 * a move; a refusal shows in the sheet, which stays open.
 */
export function EditSheet({
  path,
  editing,
  onClose,
  onMoved,
}: {
  path: string;
  editing: Editing | null;
  onClose: () => void;
  /** After a move: the moved entries left the list, so their selection goes. */
  onMoved?: () => void;
}) {
  const { t } = useTranslation();
  const refusal = useRefusal();
  const writes = useFolderWrites();
  const [editError, setEditError] = useState<string | null>(null);
  const closeSheet = () => {
    setEditError(null);
    onClose();
  };
  const failSheet = (error: unknown) => setEditError(refusal(error));
  return editing?.kind === "new-folder" ? (
    <NameSheet
      title={t("files.newFolder")}
      action={t("files.create")}
      error={editError}
      pending={writes.makeFolder.isPending}
      onOpenChange={(open) => (open ? null : closeSheet())}
      onName={(name) =>
        writes.makeFolder.mutate(
          { parent: path, name },
          {
            onSuccess: (entry) => {
              closeSheet();
              toast.success(t("files.made", { name: entry.name }));
            },
            onError: failSheet,
          },
        )
      }
    />
  ) : editing?.kind === "rename" ? (
    <NameSheet
      title={t("files.rename")}
      action={t("files.save")}
      initial={editing.entry.name}
      error={editError}
      pending={writes.move.isPending}
      onOpenChange={(open) => (open ? null : closeSheet())}
      onName={(name) =>
        name === editing.entry.name
          ? closeSheet()
          : writes.move.mutate(
              { from: editing.entry.path, to: joinPath(parentOf(editing.entry.path), name) },
              {
                onSuccess: (entry) => {
                  closeSheet();
                  toast.success(t("files.renamed", { name: entry.name }));
                },
                onError: failSheet,
              },
            )
      }
    />
  ) : editing?.kind === "move" ? (
    <MoveSheet
      entries={editing.entries}
      error={editError}
      pending={writes.moveMany.isPending}
      onOpenChange={(open) => (open ? null : closeSheet())}
      onMove={(parent) =>
        writes.moveMany.mutate(
          { paths: editing.entries.map((entry) => entry.path), parent },
          {
            onSuccess: () => {
              closeSheet();
              onMoved?.();
              const folder = parent ? nameOf(parent) : t("files.home");
              toast.success(
                editing.entries.length === 1
                  ? t("files.moved", { folder })
                  : t("files.movedMany", { count: editing.entries.length, folder }),
              );
            },
            onError: (error) => {
              const stopped = notMoved(error);
              setEditError(
                stopped
                  ? t("files.notMoved", { name: nameOf(stopped.path), reason: stopped.reason })
                  : refusal(error),
              );
            },
          },
        )
      }
    />
  ) : null;
}
