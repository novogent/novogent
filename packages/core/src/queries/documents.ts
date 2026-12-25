import type { SaveFormat, SlidesView } from "@novogent/api/schemas/documents";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useApi } from "./api.ts";
import { errorCodeOf } from "./error-key.ts";

/** How often a set-up is asked how it goes, and a file of slides whether it is drawn. */
const SETUP_MS = 1_500;
const SLIDES_MS = 1_500;

/** What the server can write and draw, followed while a set-up runs. */
export function useDocuments(enabled = true) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.documents.state.queryOptions(),
    enabled,
    refetchInterval: ({ state }) => (state.data?.setup.state === "running" ? SETUP_MS : false),
    meta: { ownErrorState: true },
  });
}

/** Starts the set-up; `useDocuments` then follows it. */
export function useSetUpDocuments() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => client.documents.setUp(),
    onSuccess: (state) => queryClient.setQueryData(orpc.documents.state.queryKey(), state),
    onError: () => tell({ tone: "error", text: t("files.documents.problem.documents") }),
  });
}

/**
 * A file's slides, asked for again while the server draws them, and once more when a set-up that
 * was missing has brought what draws them.
 */
export function useSlides(
  key: readonly unknown[],
  read: (signal?: AbortSignal) => Promise<SlidesView>,
) {
  const slides = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const view = await read(signal);
      return view.state === "ready"
        ? { state: view.state, bytes: await view.pdf.arrayBuffer() }
        : view;
    },
    refetchInterval: ({ state }) => (state.data?.state === "preparing" ? SLIDES_MS : false),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: 1,
    meta: { ownErrorState: true },
  });
  const { data, refetch } = slides;
  const lacking = data?.state === "words" && data.reason === "noProgram";
  const documents = useDocuments(lacking);
  const drawing = documents.data?.drawing === true;
  useEffect(() => {
    if (lacking && drawing) void refetch();
  }, [lacking, drawing, refetch]);
  return slides;
}

/** A text on a page a person can save as a document. */
export interface SavedText {
  name: string;
  /** Markdown, or what reads it. */
  text: string | (() => Promise<string>);
  /** The working-folder file it is from. */
  path?: string;
}

/** Writes a text as a Word or PDF file, hands it to `keep` and says what it could not hold. */
export function useSaveDocument(keep: (file: File) => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ format, name, text, path }: SavedText & { format: SaveFormat }) =>
      client.documents.save({
        format,
        name: name.trim().slice(0, 200) || t("files.saveAs.label"),
        text: typeof text === "string" ? text : await text(),
        ...(path === undefined ? {} : { path }),
      }),
    onSuccess: ({ file, leftOut }) => {
      keep(file);
      const missing = [
        leftOut.pictures ? t("files.saveAs.pictures", { count: leftOut.pictures }) : null,
        leftOut.drawings ? t("files.saveAs.drawings", { count: leftOut.drawings }) : null,
      ].filter((line) => line !== null);
      tell({
        tone: "success",
        text: [t("files.saveAs.saved", { name: file.name }), ...missing].join(" "),
      });
    },
    onError: (error) => {
      const notSetUp = errorCodeOf(error) === "NOT_SET_UP";
      if (notSetUp)
        void queryClient.invalidateQueries({ queryKey: orpc.documents.state.queryKey() });
      tell({
        tone: "error",
        text: t(notSetUp ? "files.saveAs.notSetUp" : "files.saveAs.failed"),
      });
    },
  });
}

/** Whether a Bot looks at its documents before it hands them over, and the switch for it. */
export function useLooking(botId: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const input = { botId };
  const looking = useQuery({
    ...orpc.documents.looking.queryOptions({ input }),
    meta: { ownErrorState: true },
  });
  const change = useMutation({
    mutationFn: (on: boolean) => client.documents.setLooking({ botId, on }),
    onSuccess: (saved) =>
      queryClient.setQueryData(orpc.documents.looking.queryKey({ input }), saved),
    onError: () => tell({ tone: "error", text: t("botSettings.looksError") }),
  });
  return {
    on: looking.data?.on ?? null,
    busy: change.isPending,
    change: (on: boolean) => change.mutate(on),
  };
}
