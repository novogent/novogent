import { startingMenu, type MenuLayout, type MenuState } from "@novogent/api/schemas/menu";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { toast } from "sonner";

import { client, orpc } from "@/utils/orpc";

import { railEntries } from "./rail-pages";

const DEFAULT = startingMenu();

/** Both the rail and the settings sheet read this person's menu and available destinations. */
export function useRailMenu() {
  const meta = { ownErrorState: true };
  const menu = useQuery({ ...orpc.settings.menu.queryOptions(), meta });
  const apps = useQuery({ ...orpc.apps.list.queryOptions(), meta });
  const views = useQuery({ ...orpc.views.list.queryOptions(), meta });
  const entries = useMemo(
    // An owner's list also holds apps closed to them, which they manage under Apps and never open.
    () =>
      railEntries(
        (apps.data ?? []).filter((app) => app.access.opens),
        views.data ?? [],
      ),
    [apps.data, views.data],
  );

  return {
    entries,
    layout: menu.data?.layout ?? DEFAULT,
    state: apps.data && views.data ? menu.data : undefined,
    loading: menu.isPending || apps.isPending || views.isPending,
    retry() {
      for (const list of [menu, apps, views]) if (!list.data) void list.refetch();
    },
  };
}

export function useMenuChanges(revision: number, close: () => void) {
  const { t } = useTranslation();
  const cache = useQueryClient();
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
    close();
  }

  function failed(error: unknown) {
    const conflict = error instanceof ORPCError && error.code === "CONFLICT";
    if (conflict) close();
    void cache.invalidateQueries({ queryKey: orpc.settings.menu.queryKey() });
    toast.error(t(conflict ? "menuEditor.conflict" : "menuEditor.failed"));
  }

  return {
    onSave: (layout: MenuLayout | null) => save.mutate({ revision, layout }),
    onUndo: () => undo.mutate(revision),
    busy: save.isPending || undo.isPending,
  };
}
