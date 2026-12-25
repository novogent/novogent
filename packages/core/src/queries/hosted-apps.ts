import type { HostedAccount, HostedApp, HostedRefusal } from "@novogent/api/schemas/hosted-apps";
import { useLanguage, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  accountNameTaken,
  arrangeApps,
  hostedAccountName,
  signInName,
  toolGroups,
  useHostedSignIn,
  type SignInWindow,
} from "../connections/index.ts";
import { dateFormat } from "../reader-clock.ts";
import { useApi } from "./api.ts";

/** How many apps the list shows before the person asks for all of them. */
const SHORT = 6;

/** The everyday apps of a Bot's Connections page, as the person searches them. */
export function useHostedApps(botId: string, query: string, canChange: boolean) {
  const { orpc } = useApi();
  const language = useLanguage();
  const [all, setAll] = useState(false);
  const apps = useQuery({
    ...orpc.connections.apps.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const data = apps.data?.available ? apps.data : null;
  const accounts = data?.accounts ?? [];
  // Whoever cannot connect one sees only what is connected.
  const offered = (data?.apps ?? []).filter(
    ({ slug }) => canChange || accounts.some((account) => account.app === slug),
  );
  const found = arrangeApps(offered, accounts, query, language);
  const short = !all && query.trim() === "" && found.length > SHORT;
  return {
    /** False where this Hermes has none, and while it has not answered. */
    available: data !== null,
    loading: apps.isPending,
    failed: apps.isError,
    retry: () => void apps.refetch(),
    apps: short ? found.slice(0, SHORT) : found,
    /** How many there are when some are left out, else null. */
    more: short ? found.length : null,
    showAll: () => setAll(true),
    accountsOf: (slug: string) => accounts.filter((account) => account.app === slug),
    appOf: (slug: string): HostedApp | undefined => data?.apps.find((app) => app.slug === slug),
  };
}

/** Why Hermes refused a sign-in or a change of an app's account. */
export const HOSTED_REFUSED = {
  unavailable: "connections.apps.refused.unavailable",
  sign_in: "connections.apps.refused.signIn",
  name_taken: "connections.apps.refused.nameTaken",
  failed: "connections.apps.refused.failed",
} as const satisfies Record<HostedRefusal, string>;

/** One everyday app: its accounts, its sign-in and the changes an owner makes. */
export function useHostedApp({
  botId,
  app,
  accounts,
  openWindow,
}: {
  botId: string;
  app: HostedApp;
  /** The accounts of this app. */
  accounts: readonly HostedAccount[];
  openWindow: (title: string) => SignInWindow;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  // An account is reached by every Bot on the computer, so each of their pages reads it again.
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: orpc.connections.apps.key() });
  const flow = useHostedSignIn({ client, botId, app: app.slug, onChange: refresh });
  const open = () => openWindow(t("connections.detail.opening", { service: signInName(app) }));

  const bots = useQuery(orpc.bots.list.queryOptions());
  const machine = bots.data?.find((bot) => bot.id === botId)?.machine?.id;
  const sharing = (bots.data ?? []).filter((bot) => bot.machine?.id === machine);

  const [renameProblem, setRenameProblem] = useState<string | null>(null);
  const rename = useMutation(orpc.connections.renameApp.mutationOptions({ onSettled: refresh }));
  const remove = useMutation(
    orpc.connections.removeApp.mutationOptions({
      onSettled: refresh,
      onError: () => tell({ tone: "error", text: t("connections.apps.removeFailed") }),
    }),
  );
  const badName = t("connections.apps.nameInvalid");
  const nameOf = (account: HostedAccount) => account.name ?? account.label;

  return {
    attempt: flow.attempt,
    busy:
      flow.attempt?.phase === "starting" ||
      flow.attempt?.phase === "waiting" ||
      flow.attempt?.phase === "blocked" ||
      flow.attempt?.phase === "unknown",
    signInLabel: t("connections.apps.signInWith", { service: signInName(app) }),
    refused: (reason: HostedRefusal) => t(HOSTED_REFUSED[reason]),
    /** The Bots that can use the accounts, by name. */
    sharing: new Intl.ListFormat(language, { type: "conjunction" }).format(
      sharing.map((bot) => bot.name),
    ),
    nameOf,
    /** The service's own word for an account under the name a person gave it, and its first day. */
    aboutOf: (account: HostedAccount): string => {
      if (account.state === "waiting") return t("connections.apps.waitingAccount");
      if (account.state === "ended") return t("connections.apps.endedAccount");
      const at = new Date(account.connectedAt);
      const since = Number.isNaN(at.getTime())
        ? null
        : t("connections.apps.since", {
            date: dateFormat(language, { dateStyle: "medium" }).format(at),
          });
      return [account.name ? account.label : null, since].filter(Boolean).join(" · ");
    },
    /** Signs in to the first account. */
    signIn: () => void flow.start(open()),
    /** Signs in to one more, under a name; answers what is wrong with it, or null. */
    signInAs: (text: string): string | null => {
      const name = hostedAccountName(text);
      if (!name) return badName;
      if (accountNameTaken(accounts, name)) return t(HOSTED_REFUSED.name_taken);
      void flow.start(open(), { name });
      return null;
    },
    signInAgain: (account: HostedAccount) => void flow.start(open(), { accountId: account.id }),
    reopen: () => flow.reopen(open()),
    checkAgain: () => void flow.check(),
    cancel: () => void flow.cancel(),
    clear: flow.clear,
    renaming: rename.isPending,
    renameProblem,
    clearRename: () => setRenameProblem(null),
    /** Saves a name and answers whether it was taken. */
    rename: async (account: HostedAccount, text: string): Promise<boolean> => {
      const name = hostedAccountName(text);
      if (!name) {
        setRenameProblem(badName);
        return false;
      }
      const { refused } = await rename
        .mutateAsync({ botId, accountId: account.id, name })
        .catch(() => ({ refused: "failed" as const }));
      setRenameProblem(refused ? t(HOSTED_REFUSED[refused]) : null);
      return refused === null;
    },
    removing: remove.isPending,
    remove: (account: HostedAccount, onDone: () => void) =>
      remove.mutate(
        { botId, accountId: account.id },
        {
          onSuccess: () => {
            tell({ text: t("connections.apps.removed", { account: nameOf(account) }) });
            onDone();
          },
        },
      ),
  };
}

/**
 * What a Bot can do with an app, in groups. It is asked for once `enabled`: the first question
 * makes the computer known to Nous Research, so the page explains that before.
 */
export function useHostedTools(botId: string, app: string, enabled: boolean) {
  const { orpc } = useApi();
  const tools = useQuery({
    ...orpc.connections.appTools.queryOptions({ input: { botId, app } }),
    enabled,
    staleTime: 10 * 60_000,
    retry: false,
    meta: { ownErrorState: true },
  });
  return {
    loading: enabled && tools.isPending,
    failed: tools.isError,
    retry: () => void tools.refetch(),
    groups: tools.data ? toolGroups(tools.data.tools) : null,
  };
}
