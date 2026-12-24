import type { ReadyViewEntry } from "@novogent/api/schemas/plans";
import type { ViewSummary } from "@novogent/api/schemas/views";
import { useLanguage, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import type { NameOfBot } from "./decisions.ts";

/**
 * The views Bots registered, the ready-made ones the company does not have yet, and whether the
 * reader may remove one: every person's replies draw with a view, so only an owner does.
 */
export function useCompanyViews() {
  const { orpc } = useApi();
  const language = useLanguage();
  const list = useQuery({ ...orpc.views.list.queryOptions(), meta: { ownErrorState: true } });
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const readyMade = useQuery({
    ...orpc.templates.views.queryOptions({ input: { language } }),
    meta: { ownErrorState: true },
  });
  return {
    list,
    views: list.data ?? [],
    ready: (readyMade.data ?? []).filter((view) => !view.here),
    canRemove: access.data?.superadmin === true,
  };
}

/** Which view stands open: the named one, or beside the lists (`split`) the first there is. */
export function openView(
  { list, views, ready }: Pick<ReturnType<typeof useCompanyViews>, "list" | "views" | "ready">,
  named: { view?: string; ready?: string },
  split: boolean,
): { open: ViewSummary | undefined; openReady: ReadyViewEntry | undefined } {
  const view = views.find(({ name }) => name === named.view);
  const offered = ready.find(({ id }) => id === named.ready);
  const open = offered ? undefined : split ? (view ?? views[0]) : view;
  return {
    open,
    openReady: offered ?? (split && list.isSuccess && !open ? ready[0] : undefined),
  };
}

/** Adds a ready-made view to the company; `onAdded` gets the name it stands under. */
export function useAddView(onAdded: (name: string) => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const language = useLanguage();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (view: ReadyViewEntry) => client.templates.addView({ id: view.id, language }),
    onSuccess: async (_, view) => {
      await Promise.all(
        [orpc.views.list.key(), orpc.templates.views.key(), orpc.company.audit.key()].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey }),
        ),
      );
      tell({ tone: "success", text: t("views.ready.added", { view: view.title }) });
      onAdded(view.id);
    },
    onError: (_, view) =>
      tell({ tone: "error", text: t("views.ready.addFailed", { view: view.title }) }),
  });
}

/** Removes a view at once; the change log brings it back and drawn replies keep it. */
export function useRemoveView(onRemoved: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (view: ViewSummary) => client.views.remove({ name: view.name }),
    onSuccess: (next, view) => {
      queryClient.setQueryData(orpc.views.list.queryKey(), next);
      void queryClient.invalidateQueries({ queryKey: orpc.templates.views.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      tell({ text: t("views.removed", { view: view.title }) });
      onRemoved();
    },
    onError: () => tell({ tone: "error", text: t("views.removeFailed") }),
  });
}

/** Who registered a view's current version, in words. */
export function useViewMaker(botName: NameOfBot): (by: ViewSummary["by"]) => string {
  const { t } = useTranslation();
  return (by) =>
    by.kind === "bot" && by.id
      ? botName(by.id)
      : by.kind === "person" && by.name
        ? by.name
        : t("views.someone");
}

/** A view's page with its sample data, as a reply would draw it. */
export function useDrawnView(version: string) {
  const { orpc } = useApi();
  const { data, isError } = useQuery({
    ...orpc.views.drawn.queryOptions({ input: { id: version } }),
    meta: { ownErrorState: true },
    staleTime: Number.POSITIVE_INFINITY,
  });
  return { drawn: data, failed: isError };
}

/** The same of a ready-made view, before anyone adds it. */
export function useDrawnReadyView(id: string) {
  const { orpc } = useApi();
  const language = useLanguage();
  const { data, isError } = useQuery({
    ...orpc.templates.drawnView.queryOptions({ input: { id, language } }),
    meta: { ownErrorState: true },
    staleTime: Number.POSITIVE_INFINITY,
  });
  return { drawn: data, failed: isError };
}

/** The names of the data a view reads, from its schema. */
export function viewFields(schema: Record<string, unknown> | undefined): string[] {
  const properties = schema?.properties;
  return properties && typeof properties === "object" && !Array.isArray(properties)
    ? Object.keys(properties)
    : [];
}
