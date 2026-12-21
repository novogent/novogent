import { startingMenu, type MenuLayout, type MenuState } from "@novogent/api/schemas/menu";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { client, orpc } from "@/utils/orpc";

import { railEntries } from "./rail-pages";

const DEFAULT = startingMenu();

/** Keep a draft's revision fixed while other devices or a Bot can change the saved menu. */
export function useRailMenu() {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const [draft, setDraft] = useState<MenuState | null>(null);
  const meta = { ownErrorState: true };
  const menu = useQuery({ ...orpc.settings.menu.queryOptions(), meta });
  const apps = useQuery({ ...orpc.apps.list.queryOptions(), meta });
  const views = useQuery({ ...orpc.views.list.queryOptions(), meta });
  const entries = useMemo(
    () => railEntries(apps.data ?? [], views.data ?? []),
    [apps.data, views.data],
  );

  const undo = useMutation({
    mutationFn: (revision: number) => client.settings.undoMenu({ revision }),
    onSuccess: (next) => {
      updated(next);
      toast.success(t("menuEditor.undone"));
    },
    onError: failed,
  });
  const save = useMutation({
    mutationFn: (input: { revision: number; layout: MenuLayout | null }) =>
      client.settings.setMenu(input),
    onSuccess: (next) => {
      updated(next);
      toast.success(t("menuEditor.saved"), {
        action: { label: t("menuEditor.undo"), onClick: () => undo.mutate(next.revision) },
      });
    },
    onError: failed,
  });

  function updated(next: MenuState) {
    cache.setQueryData(orpc.settings.menu.queryKey(), next);
    setDraft(null);
  }

  function failed(error: unknown) {
    const conflict = error instanceof ORPCError && error.code === "CONFLICT";
    if (conflict) setDraft(null);
    void menu.refetch();
    toast.error(t(conflict ? "menuEditor.conflict" : "menuEditor.failed"));
  }

  function edit() {
    if (!menu.data || !apps.data || !views.data) {
      for (const list of [menu, apps, views]) if (!list.data) void list.refetch();
      toast.error(t("menuEditor.unavailable"));
      return;
    }
    // Never save a partial catalog during an outage. Retired entries disappear on the next edit.
    const available = new Set(entries.map(({ id }) => id));
    setDraft({
      ...menu.data,
      layout: menu.data.layout.map((group) => ({
        ...group,
        items: group.items.filter((id) => available.has(id)),
      })),
    });
  }

  return {
    entries,
    layout: menu.data?.layout ?? DEFAULT,
    loading: menu.isPending || apps.isPending || views.isPending,
    edit,
    editor: draft && {
      layout: draft.layout,
      canUndo: draft.canUndo,
      onSave: (layout: MenuLayout | null) => save.mutate({ revision: draft.revision, layout }),
      onUndo: () => undo.mutate(draft.revision),
      busy: save.isPending || undo.isPending,
      onClose: () => setDraft(null),
    },
  };
}
