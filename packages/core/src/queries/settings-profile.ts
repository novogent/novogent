import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "./api.ts";

/** The longest name the field takes; a name is a line in menus and in the organization chart. */
export const PERSON_NAME_MAX = 80;

/** The person's picture as everyone sees it; `reread` reads the signed-in person again. */
export function useProfilePicture(picture: string | null, reread: () => Promise<unknown>) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const save = useMutation(
    orpc.settings.setPicture.mutationOptions({
      onSuccess: async () => {
        await reread();
        await queryClient.invalidateQueries({ queryKey: orpc.organization.chart.key() });
      },
    }),
  );
  return {
    shown: save.isPending ? save.variables.picture : picture,
    saving: save.isPending,
    failed: save.isError ? t("settings.profile.pictureFailed") : null,
    pick: (next: string | null) => save.mutate({ picture: next }),
  };
}

/** The person's name while they change it; `rename` tells the auth server, which owns it. */
export function useProfileName(name: string, rename: (next: string) => Promise<unknown>) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(name);
  const save = useMutation({
    mutationFn: rename,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.organization.chart.key() }),
  });
  const next = draft.trim();
  const ready = next !== "" && next !== name;
  return {
    draft,
    setDraft,
    ready,
    busy: save.isPending,
    error:
      draft.length > 0 && next === ""
        ? t("settings.profile.nameEmpty")
        : save.isError
          ? t("settings.profile.nameFailed")
          : null,
    submit: () => {
      if (ready) save.mutate(next);
    },
  };
}

/** What runs here: Novogent's and Hermes's versions, and whether Hermes answers. */
export function useAbout() {
  const { orpc } = useApi();
  const about = useQuery({ ...orpc.settings.about.queryOptions(), meta: { ownErrorState: true } });
  const server = useQuery({
    ...orpc.settings.server.queryOptions(),
    retry: 1,
    meta: { ownErrorState: true },
  });
  return {
    novogent: about.data?.novogentVersion,
    hermes: server.data?.hermesVersion,
    checking: server.isPending,
    connected: server.isSuccess,
  };
}

/**
 * The server's diagnostics as a file. `give` asks for it and hands it to the person; each app makes
 * that call itself, because a phone brings such an answer straight to storage.
 */
export function useDiagnostics(give: () => Promise<unknown>) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const [preparing, setPreparing] = useState(false);
  const run = async () => {
    setPreparing(true);
    try {
      await give();
    } catch {
      tell({ tone: "error", text: t("settings.about.diagnosticsFailed") });
    } finally {
      setPreparing(false);
    }
  };
  return { preparing, run };
}
