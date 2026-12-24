import type {
  BotPlugin,
  CatalogPlugin,
  HubSkill,
  PluginKey,
  PluginUpdate,
  ToolFamily,
  ToolSetup,
} from "@novogent/api/schemas/abilities";
import { useTranslation } from "@novogent/i18n";
import {
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState } from "react";

import {
  fallbackToolDescription,
  fallbackToolTitle,
  readableName,
  serviceChoices,
  toolFamilyKey,
} from "../knowledge/index.ts";
import { errorCode } from "../voice/problems.ts";
import { useOwner, useSwitching } from "./abilities.ts";
import { useApi } from "./api.ts";

/** Asks again every 2 s while Hermes still runs an install in the background. */
const whileRunning = (query: { state: { data?: { state: string } | undefined } }) =>
  query.state.data?.state === "running" ? 2_000 : false;

/** How the progress of a job in the background is read: from its id on, until it ends. */
const followed = (job: string | undefined) => ({
  enabled: job !== undefined,
  refetchInterval: whileRunning,
  meta: { ownErrorState: true },
});

/** What a plugin's install or update changes on its Bot. */
function usePluginsChanged(botId: string, state: string | undefined, more: QueryKey[] = []): void {
  const { orpc } = useApi();
  useRefreshWhenDone(state, [
    orpc.abilities.plugins.queryKey({ input: { botId } }),
    orpc.abilities.tools.queryKey({ input: { botId } }),
    ...more,
  ]);
}

/** Refreshes what an install changes once Hermes reports it done. */
function useRefreshWhenDone(state: string | undefined, keys: QueryKey[]): void {
  const queryClient = useQueryClient();
  const refresh = useEffectEvent(() => {
    for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey });
  });
  useEffect(() => {
    if (state === "done") refresh();
  }, [state]);
}

/** A tool family's title and line in the reader's language, or Hermes's own. */
export function useToolWords() {
  const { t } = useTranslation();
  return {
    title: (family: Pick<ToolFamily, "label" | "name">) => {
      const key = toolFamilyKey(family.name);
      return key ? t(`abilities.families.${key}.name`) : fallbackToolTitle(family);
    },
    description: (family: Pick<ToolFamily, "name" | "description">) => {
      const key = toolFamilyKey(family.name);
      return key ? t(`abilities.families.${key}.description`) : fallbackToolDescription(family);
    },
  };
}

/** The tool families the Bot has on; `families` is null while they are not known. */
export function useToolsOn(botId: string): { pending: boolean; families: ToolFamily[] | null } {
  const { orpc } = useApi();
  const tools = useQuery({
    ...orpc.abilities.tools.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  return {
    pending: tools.isPending,
    families: tools.data?.filter((family) => family.on) ?? null,
  };
}

/** The Bot's tool families and their switches. */
export function useToolFamilies(botId: string, name: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const words = useToolWords();
  const input = { botId };
  const tools = useQuery({
    ...orpc.abilities.tools.queryOptions({ input }),
    meta: { ownErrorState: true },
  });
  const switching = useSwitching<ToolFamily>({
    queryKey: orpc.abilities.tools.queryKey({ input }),
    send: async (family) => {
      const result = await client.abilities.setTool({ botId, name: family.name, on: family.on });
      if (result.settingUp)
        tell({ text: t("abilities.tools.settingUp", { name, tool: words.title(family) }) });
    },
    failed: (family) => t("abilities.tools.changeFailed", { tool: words.title(family) }),
  });
  return {
    tools,
    words,
    pending: switching.pending,
    turn: (family: ToolFamily, on: boolean) => switching.change(family, { ...family, on }),
  };
}

/** What a tool family's services need. */
export function useToolSetup(botId: string, family: string): UseQueryResult<ToolSetup> {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.abilities.toolSetup.queryOptions({ input: { botId, name: family } }),
    meta: { ownErrorState: true },
  });
}

/**
 * The service a tool family calls, as a form sets it up: the person picks one, types what it needs
 * and saves, which can turn the family on in the same step. `onDone` runs once it works.
 */
export function useToolSetupForm({
  botId,
  name,
  family,
  tool,
  setup,
  onDone,
}: {
  botId: string;
  name: string;
  /** The family's toolset key. */
  family: string;
  /** The family's title in the reader's language. */
  tool: string;
  setup: ToolSetup;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { owner, known } = useOwner();
  const { choices, elsewhere, first } = serviceChoices(setup);
  const [picked, setPicked] = useState(first);
  const [values, setValues] = useState<Record<string, string>>({});
  const [turnOn, setTurnOn] = useState(!setup.on);
  const [waiting, setWaiting] = useState<string | null>(null);
  const service = choices.find((each) => each.name === picked);

  const save = useMutation(
    orpc.abilities.setUpTool.mutationOptions({
      onSuccess: (result, input) => {
        void queryClient.invalidateQueries({
          queryKey: orpc.abilities.tools.queryKey({ input: { botId } }),
        });
        void queryClient.invalidateQueries({
          queryKey: orpc.abilities.toolSetup.queryKey({ input: { botId, name: family } }),
        });
        setValues({});
        if (result.settingUp) {
          tell({ text: t("abilities.tools.settingUp", { name, tool }) });
          onDone();
        } else if (result.ready) {
          tell({ text: t("abilities.setup.ready", { tool, name }) });
          onDone();
        } else {
          setWaiting(input.service);
        }
      },
    }),
  );

  const typed = Object.fromEntries(
    Object.entries(values)
      .map(([key, value]) => [key, value.trim()] as const)
      .filter(([key, value]) => value !== "" && service?.fields.some((field) => field.key === key)),
  );
  const changes = Object.keys(typed).length > 0 || !service?.chosen || (turnOn && !setup.on);
  const enough =
    service !== undefined &&
    (service.state !== "values" ||
      Object.keys(typed).length > 0 ||
      service.fields.some((field) => field.set));
  const ready = owner && enough && changes;
  return {
    choices,
    elsewhere,
    picked,
    pick: (next: string) => {
      setPicked(next);
      setWaiting(null);
      save.reset();
    },
    service,
    valueOf: (key: string) => values[key] ?? "",
    setValue: (key: string, value: string) => setValues((all) => ({ ...all, [key]: value })),
    turnOn,
    setTurnOn,
    owner,
    /** The reader is known not to be an owner, so the form only tells. */
    ownerOnly: known && !owner,
    /** The service that was saved and still needs more. */
    waiting,
    problem: save.isError
      ? errorCode(save.error) === "BAD_REQUEST"
        ? t("abilities.setup.refused")
        : t("abilities.setup.failed")
      : null,
    saving: save.isPending,
    ready,
    save: () => {
      if (!service || !ready) return;
      setWaiting(null);
      save.mutate({ botId, name: family, service: service.name, values: typed, turnOn });
    },
  };
}

/** Runs a plugin update to its end; `results` is null until it has one, `failed` when it never did. */
export function usePluginUpdate(botId: string) {
  const { orpc } = useApi();
  const start = useMutation(orpc.abilities.updatePlugins.mutationOptions());
  const job = start.data?.job;
  const progress = useQuery({
    ...orpc.abilities.pluginUpdateState.queryOptions({ input: { botId, job: job ?? "-" } }),
    ...followed(job),
  });
  const state = progress.data?.state;
  usePluginsChanged(botId, state, [orpc.abilities.pluginUpdates.queryKey({ input: { botId } })]);
  const failed = start.isError || state === "failed" || progress.isError;
  const results: PluginUpdate[] | null = state === "done" ? (progress.data?.results ?? null) : null;
  return {
    /** Updates one plugin, with the person's yes to what it answered before, or every one. */
    run: (choice: { name: string; accept?: "adds" | "caution" } | null) =>
      start.mutate({ botId, ...choice }),
    running: start.isPending || (job !== undefined && !failed && results === null),
    results,
    failed,
  };
}

/** The Bot's plugins, their switches and their updates. */
export function useBotPlugins(botId: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const input = { botId };
  const plugins = useQuery({
    ...orpc.abilities.plugins.queryOptions({ input }),
    meta: { ownErrorState: true },
  });
  const { owner, known } = useOwner();
  const switching = useSwitching<BotPlugin>({
    queryKey: orpc.abilities.plugins.queryKey({ input }),
    send: ({ name, on }) => client.abilities.setPlugin({ botId, name, on }),
    failed: (plugin) => t("abilities.plugins.changeFailed", { plugin: readableName(plugin.name) }),
  });
  const updates = useQuery({
    ...orpc.abilities.pluginUpdates.queryOptions({ input }),
    enabled: (plugins.data?.length ?? 0) > 0,
    meta: { ownErrorState: true },
  });
  const auto = useMutation(
    orpc.abilities.setPluginAutoUpdate.mutationOptions({
      onError: () => tell({ tone: "error", text: t("abilities.plugins.autoFailed") }),
      onSettled: () =>
        queryClient.invalidateQueries({ queryKey: orpc.abilities.pluginUpdates.key({ input }) }),
    }),
  );
  const every = usePluginUpdate(botId);
  const waiting = new Set(
    every.results?.flatMap((each) => (each.state === "review" ? each.name : [])),
  );
  return {
    plugins,
    owner,
    ownerOnly: known && !owner,
    pending: switching.pending,
    turn: (plugin: BotPlugin, on: boolean) => switching.change(plugin, { ...plugin, on }),
    updateOf: (plugin: string) => updates.data?.available.find((each) => each.name === plugin),
    /** Updating every plugin left this one for a person to decide. */
    needsYou: (plugin: string) => waiting.has(plugin),
    /** Whether plugins update on their own; null while the server has not said. */
    auto: updates.data ? (auto.isPending ? auto.variables.on : updates.data.auto) : null,
    autoBusy: auto.isPending,
    setAuto: (on: boolean) => auto.mutate({ botId, on }),
    updatable: owner && ((updates.data?.available.length ?? 0) > 0 || every.running),
    updateAll: () => every.run(null),
    updating: every.running,
    updateFailed: every.failed,
    /** What updating every plugin came to, a line for each; null before it ran. */
    updated:
      every.results?.map(({ name, state }) => ({
        name,
        text:
          state === "updated" || state === "current"
            ? t(`abilities.plugins.${state}`, { plugin: readableName(name) })
            : state === "failed"
              ? t("abilities.plugins.updateFailed", { plugin: readableName(name) })
              : `${readableName(name)}: ${t("abilities.plugins.needsYou")}`,
      })) ?? null,
  };
}

/** Updating one plugin and what the update answered: done, a question, a refusal or a failure. */
export function useOnePluginUpdate(botId: string, plugin: string) {
  const updating = usePluginUpdate(botId);
  const result = updating.results?.[0];
  const asks = result?.state === "adds" || result?.state === "caution" ? result.state : null;
  return {
    running: updating.running,
    notes: result?.notes ?? [],
    done: result?.state === "updated" || result?.state === "current" ? result.state : null,
    /** What the update would add or warns of, which a second press accepts. */
    asks,
    refused: result?.state === "refused",
    failed: updating.failed || result?.state === "failed" || result?.state === "review",
    started: result !== undefined || updating.failed,
    run: () => updating.run({ name: plugin, ...(asks ? { accept: asks } : {}) }),
  };
}

/** The keys an installed plugin reads. */
export function usePluginKeys(botId: string, plugin: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.abilities.pluginKeys.queryOptions({ input: { botId, name: plugin } }),
    meta: { ownErrorState: true },
  });
}

/** One key of a plugin as a field saves it. */
export function usePluginKeyField(botId: string, plugin: string, item: PluginKey) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [value, setValue] = useState("");
  const save = useMutation(
    orpc.abilities.savePluginKey.mutationOptions({
      onSuccess: () => {
        setValue("");
        void queryClient.invalidateQueries({ queryKey: orpc.abilities.pluginKeys.key() });
        void queryClient.invalidateQueries({ queryKey: orpc.passwords.keys.key() });
        tell({
          text: t("abilities.plugins.keyStored", { key: item.name, plugin: readableName(plugin) }),
        });
      },
      onError: () => tell({ tone: "error", text: t("abilities.plugins.keyFailed") }),
    }),
  );
  return {
    value,
    setValue,
    ready: value.trim() !== "",
    saving: save.isPending,
    save: () => {
      if (value.trim() && !save.isPending)
        save.mutate({ botId, name: plugin, key: item.name, value });
    },
  };
}

/** Removes a plugin from the Bot. */
export function useRemovePlugin(botId: string, plugin: string, onRemoved: () => void) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const title = readableName(plugin);
  const remove = useMutation(
    orpc.abilities.removePlugin.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: orpc.abilities.key() });
        tell({ text: t("abilities.plugins.removedDone", { plugin: title }) });
        onRemoved();
      },
      onError: () =>
        tell({ tone: "error", text: t("abilities.plugins.removeFailed", { plugin: title }) }),
    }),
  );
  return { busy: remove.isPending, remove: () => remove.mutate({ botId, name: plugin }) };
}

const TIERS = new Set(["official", "verified", "community"]);
const TRUST = new Set(["builtin", "trusted", "community"]);
const SEVERITY = new Set(["critical", "high", "medium", "low"]);

/** Whose a plugin or a hub skill is, and how grave a finding is; an unknown one reads as such. */
export function useStoreWords() {
  const { t } = useTranslation();
  return {
    tier: (plugin: CatalogPlugin): string =>
      t(`abilities.plugins.store.tier.${TIERS.has(plugin.tier) ? plugin.tier : "community"}`),
    trust: (skill: HubSkill): string =>
      t(`abilities.hub.trust.${TRUST.has(skill.trust) ? skill.trust : "community"}`),
    severity: (severity: string): string =>
      SEVERITY.has(severity) ? t(`abilities.hub.severity.${severity}`) : severity,
  };
}

/** Hermes's plugin catalog searched for `term`; an empty one asks nothing. */
export function usePluginSearch(botId: string, term: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.abilities.pluginSearch.queryOptions({ input: { botId, query: term } }),
    enabled: term !== "",
    staleTime: 5 * 60_000,
    meta: { ownErrorState: true },
  });
}

/** Installs a plugin of the catalog into the Bot. */
export function usePluginInstall(botId: string, plugin: CatalogPlugin) {
  const { orpc } = useApi();
  const { owner, known } = useOwner();
  const install = useMutation(orpc.abilities.pluginInstall.mutationOptions());
  const job = install.data?.job;
  const progress = useQuery({
    ...orpc.abilities.pluginInstallState.queryOptions({ input: { botId, job: job ?? "-" } }),
    ...followed(job),
  });
  const state = progress.data?.state;
  usePluginsChanged(botId, state);
  return {
    owner,
    ownerOnly: known && !owner,
    installed: plugin.installed || state === "done",
    installing: install.isPending || (job !== undefined && (!state || state === "running")),
    failed: install.isError || state === "failed" || progress.isError,
    install: () => install.mutate({ botId, name: plugin.name }),
  };
}

/** Hermes's skills hub searched for `term`; an empty one asks nothing. */
export function useHubSearch(botId: string, term: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.abilities.hubSearch.queryOptions({ input: { botId, query: term } }),
    enabled: term !== "",
    staleTime: 60_000,
    meta: { ownErrorState: true },
  });
}

/** Installs know-how of the hub into the Bot, after Hermes's scan of it. */
export function useHubInstall(botId: string, skill: HubSkill) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const { owner, known } = useOwner();
  const scan = useQuery({
    ...orpc.abilities.hubScan.queryOptions({ input: { botId, identifier: skill.identifier } }),
    staleTime: 5 * 60_000,
    meta: { ownErrorState: true },
  });
  const install = useMutation(orpc.abilities.hubInstall.mutationOptions());
  const action = install.data?.action;
  const progress = useQuery({
    ...orpc.abilities.hubInstallState.queryOptions({ input: { botId, action: action ?? "-" } }),
    ...followed(action),
  });
  const state = progress.data?.state;
  useRefreshWhenDone(state, [orpc.abilities.skills.queryKey({ input: { botId } })]);
  const installing = install.isPending || (action !== undefined && (!state || state === "running"));
  return {
    scan,
    ownerOnly: known && !owner,
    installed: skill.installed || state === "done",
    installing,
    refusal:
      errorCode(install.error) === "BLOCKED"
        ? t("abilities.hub.blocked")
        : install.isError || state === "failed" || progress.isError
          ? t("abilities.hub.installFailed")
          : null,
    ready: owner && scan.isSuccess && scan.data.policy !== "block" && !installing,
    install: () => install.mutate({ botId, identifier: skill.identifier }),
  };
}
