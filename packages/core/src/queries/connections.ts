import type {
  BotConnection,
  CatalogConnection,
  ConnectionHealth,
  ConnectionOperation,
  ConnectionTools,
} from "@novogent/api/schemas/connections";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  type ConnectionAttempt,
  connectionName,
  connectionRowStatus,
  connectionsTileNote,
  isConnecting,
  isOperationDone,
  isSecureReturn,
  newerOperation,
  operationCounts,
  type SignInWindow,
  useConnect,
} from "../connections/index.ts";
import { useApi } from "./api.ts";

/** The Bot page's Connections tile: "3 on", "Off" or "Connecting", lit while any is on. */
export function useConnectionsNote(botId: string): {
  label: string;
  note?: string;
  live?: boolean;
} {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const summary = useQuery({
    ...orpc.connections.summary.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const label = t("connections.tile.label");
  if (summary.isError) return { label, note: t("connections.tile.error") };
  if (!summary.data) return { label };
  const note = connectionsTileNote(summary.data);
  return note.key === "connections.tile.on"
    ? { label, note: t(note.key, { count: note.count }), live: true }
    : { label, note: t(note.key) };
}

/** Whether the person is busy with an attempt: it is being added or its sign-in is open. */
export const isSigningIn = (attempt: ConnectionAttempt | undefined): boolean =>
  attempt?.phase === "adding" || attempt?.phase === "signing-in" || attempt?.phase === "blocked";

/**
 * A Bot's connections and every change to them. `openWindow` makes the place a sign-in shows in,
 * inside the press that starts it; `onRemoved` runs once a connection is gone, whose notice offers
 * to connect it again.
 */
export function useBotConnections({
  botId,
  name,
  returnOrigin,
  openWindow,
  onRemoved,
}: {
  botId: string;
  name: string;
  returnOrigin: string;
  openWindow: (title: string) => SignInWindow;
  onRemoved: () => void;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const overview = useQuery({
    ...orpc.connections.overview.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: orpc.connections.overview.key({ input: { botId } }),
      }),
      queryClient.invalidateQueries({ queryKey: orpc.connections.summary.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.connections.health.key() }),
      // A starter that needs a connection shows once it is on.
      queryClient.invalidateQueries({ queryKey: orpc.bots.starters.key() }),
    ]);
  const flow = useConnect({ client, botId, returnOrigin, onChange: () => void refresh() });
  const [taken, setTaken] = useState(false);

  const data = overview.data?.available ? overview.data : null;
  const switchedOn = (data?.connections ?? []).filter(
    (connection) => connection.enabled && !connection.managed,
  );
  const healthQueries = useQueries({
    queries: switchedOn.map((connection) => ({
      ...orpc.connections.health.queryOptions({ input: { botId, connection: connection.name } }),
      staleTime: 5 * 60_000,
      retry: false,
      meta: { ownErrorState: true },
    })),
  });
  const health: Record<string, ConnectionHealth | "checking" | undefined> = Object.fromEntries(
    switchedOn.map((connection, i) => {
      const query = healthQueries[i];
      return [connection.name, query?.isPending ? "checking" : query?.data?.health];
    }),
  );

  const opening = (connection: string) =>
    openWindow(t("connections.detail.opening", { service: connectionName(connection) }));
  const connect = (connection: string, signIn: boolean) =>
    void flow.connect(connection, signIn ? opening(connection) : null);
  const entryOf = (connection: string) =>
    data?.catalog.find((candidate) => candidate.name === connection);

  const failed = () => tell({ tone: "error", text: t("connections.failure.saveFailed") });
  const toggle = useMutation(
    orpc.connections.setEnabled.mutationOptions({
      onSettled: () => void refresh(),
      onError: failed,
    }),
  );
  const remove = useMutation(
    orpc.connections.remove.mutationOptions({
      onSuccess: (_, { connection }) => {
        void refresh();
        onRemoved();
        tell({
          text: t("connections.detail.removed", { service: connectionName(connection), name }),
          action: {
            label: t("connections.detail.undo"),
            onPress: () => connect(connection, entryOf(connection)?.signIn === "browser"),
          },
        });
      },
      onError: failed,
    }),
  );

  return {
    overview,
    /** Null while nothing was read, or when this Hermes has no connections. */
    data,
    entryOf,
    ownOf: (connection: string) =>
      data?.connections.find((candidate) => candidate.name === connection),
    /** The offered connections with their descriptions, as the list shows them. */
    catalog: (data?.catalog ?? []).map((entry) => ({
      ...entry,
      description: t(`connections.about.${entry.name}`, { defaultValue: "" }),
    })),
    health,
    attempts: flow.attempts,
    /** The Bot already has a connection of the name the person typed. */
    taken,
    adding: Object.values(flow.attempts).some((attempt) => attempt.phase === "adding"),
    connect,
    /** Adds one by its address; answers false when its name is taken. */
    addByAddress: (input: Parameters<typeof flow.addByAddress>[0]): Promise<boolean> => {
      setTaken(false);
      const window = input.signIn === "browser" ? openWindow(input.name) : null;
      return flow.addByAddress(input, window).then((added) => {
        if (!added) setTaken(true);
        return added;
      });
    },
    reopen: (connection: string) => flow.reopen(connection, opening(connection)),
    cancel: (connection: string) => void flow.cancel(connection),
    toggle: (connection: string, enabled: boolean) => toggle.mutate({ botId, connection, enabled }),
    remove: (connection: string) => remove.mutate({ botId, connection }),
  };
}

/** One connection's line and its check on request, which says how it went in words. */
export function useConnectionCheck(botId: string, connection: BotConnection, signingIn: boolean) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const service = connectionName(connection.name);
  const check = useMutation(orpc.connections.health.mutationOptions());
  const health = check.data?.health;
  return {
    status: connectionRowStatus(connection, check.isPending ? "checking" : health, signingIn),
    checking: check.isPending,
    check: () => check.mutate({ botId, connection: connection.name }),
    said:
      health === "ok"
        ? t("connections.detail.checkOk", { count: check.data?.tools ?? 0 })
        : health === "signin"
          ? t("connections.detail.checkSignIn", { service })
          : health === "down" || check.isError
            ? t("connections.detail.checkDown", { service })
            : null,
  };
}

/** Which of a connection's tools the Bot gets; reading them connects to the service. */
export function useConnectionTools({
  botId,
  name,
  connection,
}: {
  botId: string;
  name: string;
  connection: string;
}) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const service = connectionName(connection);
  const input = { botId, connection };
  const queryKey = orpc.connections.tools.queryKey({ input });
  const offer = useQuery({
    ...orpc.connections.tools.queryOptions({ input }),
    staleTime: 60_000,
    retry: false,
    meta: { ownErrorState: true },
  });
  const save = useMutation(
    orpc.connections.setTools.mutationOptions({
      // Each save carries the whole choice, so a later one never overtakes an earlier one.
      scope: { id: `connection-tools:${botId}:${connection}` },
      onError: () => {
        tell({ tone: "error", text: t("connections.failure.saveFailed") });
        void queryClient.invalidateQueries({ queryKey });
      },
    }),
  );
  const put = (next: ConnectionTools) => {
    queryClient.setQueryData(queryKey, next);
    const names = (on: boolean) => next.tools.flatMap((tool) => (tool.on === on ? tool.name : []));
    save.mutate({ ...input, on: names(true), off: names(false), later: next.later });
  };
  const data = offer.data;
  return {
    offer,
    /** Why there are no tools to show, or null. */
    problem:
      offer.isError || (data && data.health !== "ok")
        ? t(
            data?.health === "signin"
              ? "connections.detail.checkSignIn"
              : "connections.detail.checkDown",
            { service },
          )
        : null,
    switchTool: (tool: string, on: boolean) => {
      if (data)
        put({
          ...data,
          tools: data.tools.map((each) => (each.name === tool ? { ...each, on } : each)),
        });
    },
    switchLater: (later: boolean) => {
      if (data) put({ ...data, later });
    },
    switchAll: (on: boolean) => {
      if (!data) return;
      put({ ...data, tools: data.tools.map((tool) => ({ ...tool, on })) });
      tell({
        text: t("connections.tools.saved", { name, service }),
        action: { label: t("connections.detail.undo"), onPress: () => put(data) },
      });
    },
  };
}

/** Another Bot a connection can go to as well: whether it has it, and adding it there. */
export function useAlsoFor({
  botId,
  connection,
  entry,
  returnOrigin,
  openWindow,
}: {
  botId: string;
  connection: string;
  entry: CatalogConnection | undefined;
  returnOrigin: string;
  openWindow: (title: string) => SignInWindow;
}) {
  const { t } = useTranslation();
  const { client, orpc } = useApi();
  const summary = useQuery({
    ...orpc.connections.summary.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const flow = useConnect({
    client,
    botId,
    returnOrigin,
    onChange: () => void summary.refetch(),
  });
  const attempt = flow.attempts[connection];
  return {
    has:
      attempt?.phase === "connected" ||
      (summary.data?.available === true && summary.data.names.includes(connection)),
    failed: attempt?.phase === "failed",
    busy: isSigningIn(attempt),
    loading: summary.isPending,
    add: () =>
      void flow.connect(
        connection,
        entry?.signIn === "browser"
          ? openWindow(t("connections.detail.opening", { service: connectionName(connection) }))
          : null,
      ),
  };
}

/** A connection card in a Bot's chat: its newest state and the answers to it. */
export function useConnectionCard(botId: string, name: string, frame: ConnectionOperation) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const live = useQuery({
    ...orpc.connections.operation.queryOptions({ input: { botId, operationId: frame.id } }),
    enabled: false,
    meta: { ownErrorState: true },
  });
  const operation = live.data ? newerOperation(frame, live.data) : frame;
  const closed = live.isSuccess && live.data === null;
  const respond = useMutation(
    orpc.connections.respond.mutationOptions({ onSettled: () => void live.refetch() }),
  );
  // Finishing while an answered row connects would end it unconnected; the card waits a moment.
  const connecting = isConnecting(operation);
  const counts = operationCounts(operation);
  const answer = (
    targets: { name: string; approved: boolean; values?: Record<string, string> }[],
    finish: boolean,
  ) => respond.mutate({ botId, operationId: operation.id, answer: { targets, finish } });

  return {
    operation,
    /** What is left of a card that is over, or null while it waits. */
    receipt:
      closed || isOperationDone(operation)
        ? closed && counts.connected === 0
          ? t("connections.card.closed")
          : t("connections.card.receipt", counts)
        : null,
    title:
      operation.targets.length === 0
        ? t("connections.card.suggest", { name })
        : t("connections.card.title", { name, count: operation.targets.length }),
    sending: respond.isPending,
    connecting,
    holding: respond.isPending || live.isFetching || connecting,
    failed: respond.isError,
    /** Answers one row; `values` are what it asked the person to type. */
    answer: (target: string, approved: boolean, values?: Record<string, string>) =>
      answer([{ name: target, approved, ...(values ? { values } : {}) }], false),
    /** Closes the card with every open row turned down. */
    notNow: () =>
      answer(
        operation.targets
          .filter((target) => !target.resolved && target.state === "waiting")
          .map((target) => ({ name: target.name, approved: false })),
        true,
      ),
    finish: () => answer([], true),
  };
}

/** What a connection added by its address needs before it can be sent. */
export function connectionAddressProblems(input: { url: string; name: string }): {
  url: boolean;
  name: boolean;
} {
  let secure = false;
  try {
    const url = new URL(input.url.trim());
    // The server reaches its own machine without encryption, and any other only with it.
    secure =
      url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost");
  } catch {
    // Not an address at all.
  }
  return { url: !secure, name: !/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(input.name) };
}

/** Whether a service can send the person back to `origin`. */
export const isSecureOrigin = (origin: string): boolean => isSecureReturn(new URL(origin));
