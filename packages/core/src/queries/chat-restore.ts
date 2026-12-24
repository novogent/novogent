import type { Checkpoint, RestoreResult } from "@novogent/api/schemas/checkpoints";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useState } from "react";

import { useApi, type Api } from "./api.ts";

/** What a chat knows about its file snapshots, for the change cards in its replies. */
export interface Snapshots {
  botId: string;
  topic: string | null;
  /** Whether the chat's session takes snapshots; null until Hermes answered. */
  enabled: boolean | null;
  /** The snapshot each finished reply's changes go back to, by the reply's entry id. */
  byReply: ReadonlyMap<string, Checkpoint>;
  /** A reply is being written, so every file cannot be restored yet. */
  running: boolean;
}

export const SnapshotsContext = createContext<Snapshots | null>(null);

/** The query keys a restore changes: the chat's snapshots and its restores. */
export const snapshotKeys = (orpc: Api["orpc"]) => [
  orpc.checkpoints.list.key(),
  orpc.checkpoints.restores.key(),
];

export type RestoreRefusal = Extract<RestoreResult, { ok: false }>;

/**
 * How a snapshot differs from the files now, read while `open`, and the restore of one file or of
 * all. `run` resolves to how many files a person's own edits kept as they are, or null when nothing
 * was restored, which `refusal` explains.
 */
export function useSnapshotRestore(snapshots: Snapshots, checkpoint: Checkpoint, open: boolean) {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const chat = { botId: snapshots.botId, topic: snapshots.topic };
  const diff = useQuery({
    ...orpc.checkpoints.diff.queryOptions({ input: { ...chat, checkpoint: checkpoint.id } }),
    enabled: open,
    meta: { ownErrorState: true },
  });
  const [refusal, setRefusal] = useState<RestoreRefusal | null>(null);
  const restore = useMutation(
    orpc.checkpoints.restore.mutationOptions({
      onSettled: () =>
        Promise.all(
          snapshotKeys(orpc).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
        ),
    }),
  );
  const run = async (file?: string): Promise<{ kept: number } | null> => {
    if (!diff.data?.ok || !diff.data.version) return null;
    const version = diff.data.version;
    setRefusal(null);
    const result = await restore
      .mutateAsync({ ...chat, version, checkpoint: checkpoint.id, ...(file ? { file } : {}) })
      .catch(() => null);
    if (!result) {
      setRefusal({ ok: false, reason: "refused", detail: null });
      return null;
    }
    if (!result.ok) {
      setRefusal(result);
      if (result.reason === "stale") await diff.refetch();
      return null;
    }
    return { kept: result.kept.length };
  };
  return {
    diff,
    files: diff.data?.ok ? diff.data.files : [],
    /** The changes could not be verified, so nothing can be restored. */
    unsafe: diff.data?.ok === true && !diff.data.version,
    /** Hermes no longer keeps the snapshot. */
    gone: diff.data?.ok === false || refusal?.reason === "gone",
    refusal,
    run,
    pending: restore.isPending,
    /** The file being restored; null for all of them. */
    restoring: restore.isPending ? (restore.variables?.file ?? null) : undefined,
  };
}
