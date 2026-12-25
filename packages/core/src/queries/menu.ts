import {
  startingMenu,
  type MenuLayout,
  type MenuPage,
  type MenuState,
} from "@novogent/api/schemas/menu";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { railEntries } from "../menu-pages.ts";
import { useApi } from "./api.ts";

const DEFAULT = startingMenu();
const NONE: readonly MenuPage[] = [];

/**
 * Both the rail and the settings sheet read this person's menu and available destinations. `lacks`
 * names the pages this client does not have; pass a constant, since the entries are kept by it.
 */
export function useRailMenu(lacks = NONE) {
  const { orpc } = useApi();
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
      ).filter((entry) => entry.kind !== "page" || !lacks.includes(entry.id)),
    [apps.data, views.data, lacks],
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

/**
 * Saves and undoes the person's menu. A save shows at once and goes back if the server refuses it;
 * `close` runs once a change is in, or when the menu it was made on is no longer the current one.
 */
export function useMenuChanges(close?: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const cache = useQueryClient();
  const queryKey = orpc.settings.menu.queryKey();
  const undo = useMutation({
    mutationFn: (revision: number) => client.settings.undoMenu({ revision }),
    onSuccess: (next) => {
      updated(next);
      tell({ tone: "success", text: t("menuEditor.undone") });
    },
    onError: failed,
  });
  const save = useMutation({
    mutationFn: (input: { revision: number; layout: MenuLayout | null }) =>
      client.settings.setMenu(input),
    onMutate: async ({ layout }) => {
      await cache.cancelQueries({ queryKey });
      const before = cache.getQueryData(queryKey);
      if (before && layout) cache.setQueryData(queryKey, { ...before, layout });
      return before;
    },
    onSuccess: (next) => {
      updated(next);
      tell({
        tone: "success",
        text: t("menuEditor.saved"),
        action: { label: t("menuEditor.undo"), onPress: () => undo.mutate(next.revision) },
      });
    },
    onError: (error, _input, before) => {
      if (before) cache.setQueryData(queryKey, before);
      failed(error);
    },
  });

  function updated(next: MenuState) {
    cache.setQueryData(queryKey, next);
    close?.();
  }

  function failed(error: unknown) {
    const conflict = error instanceof ORPCError && error.code === "CONFLICT";
    if (conflict) close?.();
    void cache.invalidateQueries({ queryKey });
    tell({ tone: "error", text: t(conflict ? "menuEditor.conflict" : "menuEditor.failed") });
  }

  return {
    save: (revision: number, layout: MenuLayout | null) => save.mutate({ revision, layout }),
    undo: (revision: number) => undo.mutate(revision),
    busy: save.isPending || undo.isPending,
  };
}
