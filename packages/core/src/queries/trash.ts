import type { TrashItem } from "@novogent/api/schemas/trash";
import { useTranslation } from "@novogent/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";

import { dateFormat } from "../index.ts";
import { useApi } from "./api.ts";

/**
 * Brings back what was deleted, and says so or that it failed. Used by the Undo of a delete's notice
 * and by the Deleted page; resolves true once it is back.
 */
export function useRestoreTrash() {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    async (id: string, kind: TrashItem["kind"], name: string): Promise<boolean> => {
      try {
        await client.trash.restore({ id });
      } catch {
        tell({ tone: "error", text: t("trash.restoreFailed", { name }) });
        return false;
      }
      // A Bot returns to every list and page that names Bots, a topic to its Bot's.
      void queryClient.invalidateQueries();
      tell({ text: t(kind === "bot" ? "trash.botRestored" : "trash.topicRestored", { name }) });
      return true;
    },
    [client, queryClient, t, tell],
  );
}

/** What a row of the Deleted page says and offers. */
export interface TrashRow {
  item: TrashItem;
  name: string;
  /** Which Bot a topic was with, who deleted it and when it goes for good. */
  about: string[];
  /** Why it cannot be restored here, or why it could not be deleted for good; null otherwise. */
  note: string | null;
  canRestore: boolean;
  canPurge: boolean;
}

/**
 * The Deleted page: what was deleted in the last 30 days, newest first, as Bots and topics, and what
 * the person does with one. `busy` is the entry a change is under way on.
 */
export function useTrash() {
  const { t, i18n } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const list = useQuery({ ...orpc.trash.list.queryOptions(), meta: { ownErrorState: true } });
  const restoreEntry = useRestoreTrash();
  const [busy, setBusy] = useState<string | null>(null);

  const rows = useMemo(() => {
    const day = dateFormat(i18n.language, { day: "numeric", month: "short", year: "numeric" });
    return (list.data ?? []).map((item): TrashRow => {
      const deleted = day.format(item.deletedAt);
      const note = item.needsBot
        ? item.botName
          ? t("trash.botFirst", { name: item.botName })
          : t("trash.botFirstUnnamed")
        : item.failure
          ? t(`trash.failed.${item.failure}`)
          : item.mine
            ? null
            : t("trash.notYours");
      return {
        item,
        name: item.name ?? t("trash.untitled"),
        about: [
          ...(item.botName ? [t("trash.with", { name: item.botName })] : []),
          item.deletedBy
            ? t("trash.deletedBy", { name: item.deletedBy, date: deleted })
            : t("trash.deletedOn", { date: deleted }),
          t("trash.goesOn", { date: day.format(item.goesAt) }),
        ],
        note,
        canRestore: item.mine && !item.needsBot,
        canPurge: item.mine && !item.needsBot,
      };
    });
  }, [i18n.language, list.data, t]);

  const restore = async ({ item, name }: TrashRow) => {
    setBusy(item.id);
    await restoreEntry(item.id, item.kind, name);
    setBusy(null);
  };

  /** Deletes it for good now; resolves true unless the request itself failed. */
  const purge = async ({ item, name }: TrashRow): Promise<boolean> => {
    setBusy(item.id);
    try {
      const { gone } = await client.trash.purge({ id: item.id });
      tell(
        gone
          ? { text: t("trash.purged", { name }) }
          : { tone: "error", text: t("trash.purgeLater", { name }) },
      );
      return true;
    } catch {
      tell({ tone: "error", text: t("trash.purgeFailed", { name }) });
      return false;
    } finally {
      setBusy(null);
      void queryClient.invalidateQueries({ queryKey: orpc.trash.key() });
    }
  };

  return {
    list,
    bots: rows.filter(({ item }) => item.kind === "bot"),
    topics: rows.filter(({ item }) => item.kind === "topic"),
    busy,
    restore,
    purge,
  };
}
