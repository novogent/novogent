import {
  cleanAddress,
  type NeverRule,
  type NeverRuleValues,
  type NeverTo,
  type NeverWhat,
} from "@novogent/api/schemas/never-rules";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { connectionName, readableName } from "../index.ts";
import { useApi } from "./api.ts";

// What Bots never do: the list on the operating policy page, the sentence a rule is made of, and
// the example that asks the check itself.

type RuleWords = Omit<NeverRuleValues, "bots">;

/** The addresses of a text with one on each line, and the lines that hold none. */
export function addressesIn(text: string): { good: string[]; bad: string[] } {
  const parts = text.split(/[\n,;]+/).flatMap((part) => part.trim() || []);
  const read = parts.map((part) => ({ part, clean: cleanAddress(part) }));
  return {
    good: [...new Set(read.flatMap(({ clean }) => clean ?? []))],
    bad: read.flatMap(({ part, clean }) => (clean === null ? [part] : [])),
  };
}

/** A rule as a sentence, and whom and what it is for under it. */
export function useNeverWords(botName: (id: string) => string) {
  const { t, i18n } = useTranslation();
  const listed = (items: string[]) =>
    new Intl.ListFormat(i18n.language, { type: "disjunction" }).format(items);
  const sentence = (rule: RuleWords) => {
    if (rule.what === "remove") return t("company.policy.never.says.remove");
    const to = listed(
      rule.addresses.map((each) =>
        each.startsWith("@") ? t("company.policy.never.domain", { domain: each.slice(1) }) : each,
      ),
    );
    return rule.what === "tool"
      ? t(`company.policy.never.says.tool.${rule.to}`, { to, tool: readableName(rule.tool ?? "") })
      : t(`company.policy.never.says.send.${rule.to}`, { to });
  };
  const scope = (rule: Pick<NeverRuleValues, "bots" | "connection">) =>
    [
      rule.bots === null
        ? t("company.policy.never.everyBot")
        : new Intl.ListFormat(i18n.language).format(rule.bots.map(botName)),
      rule.connection ? connectionName(rule.connection) : t("company.policy.never.anywhere"),
    ].join(" · ");
  return { sentence, scope };
}

/** The rules as the person may read them, and taking one away with its undo. */
export function useNeverRules() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const list = useQuery({ ...orpc.neverRules.list.queryOptions(), meta: { ownErrorState: true } });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.neverRules.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
  };
  const again = useMutation({
    mutationFn: ({ bots, what, connection, tool, to, addresses }: NeverRule) =>
      client.neverRules.add({ bots, what, connection, tool, to, addresses }),
    onSuccess: ({ holds }) => {
      if (!holds) tell({ text: t("company.policy.never.later") });
    },
    onError: () => tell({ tone: "error", text: t("company.policy.never.failed") }),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (rule: NeverRule) => client.neverRules.remove({ id: rule.id }),
    onSuccess: ({ holds }, rule) =>
      tell({
        text: t(holds ? "company.policy.never.removed" : "company.policy.never.removedLater"),
        action: { label: t("company.policy.undo"), onPress: () => again.mutate(rule) },
      }),
    onError: () => tell({ tone: "error", text: t("company.policy.never.failed") }),
    onSettled: refresh,
  });
  return {
    list,
    rules: list.data?.rules ?? [],
    remove: remove.mutate,
    removing: remove.isPending ? remove.variables.id : null,
    refresh,
  };
}

/** The connections of these Bots, by the name Hermes keeps; everyday apps are on every Bot. */
function useConnectionsOf(bots: string[]) {
  const { orpc } = useApi();
  const quiet = { retry: false, staleTime: 60_000, meta: { ownErrorState: true } };
  const [first = ""] = bots;
  const own = useQueries({
    queries: bots.map((botId) => ({
      ...orpc.connections.summary.queryOptions({ input: { botId } }),
      ...quiet,
    })),
  });
  const apps = useQuery({
    ...orpc.connections.apps.queryOptions({ input: { botId: first } }),
    ...quiet,
    enabled: first !== "",
  });
  /** Each connection with a Bot that has it, so its tools can be asked for. */
  const known = new Map<string, { botId: string; app: boolean; label: string }>();
  own.forEach(({ data }, at) => {
    const botId = bots[at];
    if (!data?.available || !botId) return;
    for (const name of data.names)
      if (!known.has(name)) known.set(name, { botId, app: false, label: connectionName(name) });
  });
  if (apps.data?.available)
    for (const { app } of apps.data.accounts)
      if (!known.has(app)) {
        const label = apps.data.apps.find(({ slug }) => slug === app)?.name ?? connectionName(app);
        known.set(app, { botId: first, app: true, label });
      }
  return { known, reading: own.some(({ isLoading }) => isLoading) || apps.isLoading };
}

/** What a sentence names: the Bots, the action and the connection with its tool. */
export function useNeverDraft(everyBot: string[], start: string[] | null = null) {
  const { orpc } = useApi();
  const [bots, setBots] = useState(start);
  const [what, setWhat] = useState<NeverWhat>("send");
  const [connection, setConnection] = useState("");
  const [tool, setTool] = useState("");
  const { known, reading } = useConnectionsOf(bots ?? everyBot);
  const at = known.get(connection);
  const quiet = { retry: false, staleTime: 60_000, meta: { ownErrorState: true } };
  const botId = at?.botId ?? "";
  const asks = what === "tool" && at !== undefined;
  const own = useQuery({
    ...orpc.connections.tools.queryOptions({ input: { botId, connection } }),
    ...quiet,
    enabled: asks && !at.app,
  });
  const hosted = useQuery({
    ...orpc.connections.appTools.queryOptions({ input: { botId, app: connection } }),
    ...quiet,
    enabled: asks && at.app,
  });
  const offer = at?.app ? hosted : own;
  return {
    bots,
    setBots,
    what,
    setWhat: (next: NeverWhat) => {
      setWhat(next);
      setTool("");
    },
    connection,
    setConnection: (next: string) => {
      setConnection(next);
      setTool("");
    },
    tool,
    setTool,
    connections: [...known]
      .map(([value, { label }]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    reading,
    tools: (offer.data?.tools ?? []).map(({ name, description }) => ({
      value: name,
      label: readableName(name),
      detail: description.slice(0, 120) || undefined,
    })),
    /** The service answered no tools: it is down or waits for a sign-in. */
    noTools: asks && !offer.isLoading && (offer.data?.tools.length ?? 0) === 0,
    readingTools: asks && offer.isLoading,
    values: {
      bots,
      what,
      connection: connection || null,
      tool: what === "tool" ? tool || null : null,
    },
    complete: (bots === null || bots.length > 0) && (what !== "tool" || tool !== ""),
  };
}
export type NeverDraft = ReturnType<typeof useNeverDraft>;

/** The sheet that adds a rule: the sentence as it stands, what is missing, and saving it. */
export function useNeverForm(everyBot: string[], onSaved: () => void) {
  const { t, i18n } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const draft = useNeverDraft(everyBot);
  const [chosen, setTo] = useState<NeverTo>("these");
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const to = draft.what === "remove" ? "anyone" : chosen;
  const { good, bad } = addressesIn(text);
  const names = to !== "anyone";
  const rule: NeverRuleValues = { ...draft.values, to, addresses: names ? good : [] };
  const problem = !names
    ? null
    : bad.length > 0
      ? t("company.policy.never.notAnAddress", {
          text: new Intl.ListFormat(i18n.language).format(bad),
        })
      : good.length === 0
        ? t("company.policy.never.noAddress")
        : null;
  const save = useMutation(
    orpc.neverRules.add.mutationOptions({
      onSuccess: ({ holds }) => {
        tell({ text: t(holds ? "company.policy.never.added" : "company.policy.never.later") });
        onSaved();
      },
      onError: (error) => {
        const full = error instanceof ORPCError && error.code === "FULL";
        tell({
          tone: "error",
          text: t(full ? "company.policy.never.full" : "company.policy.never.failed"),
        });
      },
      onSettled: () => {
        void queryClient.invalidateQueries({ queryKey: orpc.neverRules.key() });
        void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      },
    }),
  );
  return {
    draft,
    to,
    setTo,
    text,
    setText,
    rule,
    /** Whether the sentence can be read already, before every word of it is chosen. */
    readable: draft.complete && (!names || good.length > 0),
    error: tried ? problem : null,
    incomplete: tried && !draft.complete,
    saving: save.isPending,
    save: () => {
      setTried(true);
      if (draft.complete && !problem) save.mutate(rule);
    },
  };
}

/** "Try an example": asks the check whether it would refuse such a call. Nothing is sent. */
export function useNeverExample(everyBot: string[], rules: readonly NeverRule[]) {
  const { orpc } = useApi();
  const [first = ""] = everyBot;
  const [bot, setBot] = useState(first);
  const draft = useNeverDraft(everyBot, first ? [first] : null);
  const [to, setTo] = useState("");
  const ask = useMutation(orpc.neverRules.try.mutationOptions());
  const { what, connection, tool } = draft.values;
  return {
    draft,
    bot,
    setBot: (next: string) => {
      setBot(next);
      draft.setBots([next]);
      ask.reset();
    },
    to,
    setTo: (next: string) => {
      setTo(next);
      ask.reset();
    },
    forget: ask.reset,
    ready: bot !== "" && draft.complete,
    asking: ask.isPending,
    failed: ask.isError,
    run: () => ask.mutate({ bot, what, connection, tool, to: what === "remove" ? "" : to }),
    /** Undefined before it was asked, null when the call goes through. */
    answer: ask.data
      ? ask.data.refused
        ? { rule: rules.find(({ id }) => id === ask.data.rule) ?? null }
        : null
      : undefined,
  };
}
