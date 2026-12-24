import type { ModelChoice } from "@novogent/api/schemas/accounts";
import type {
  EmbeddingModel,
  EmbeddingModels,
  MemoryHostProblem,
} from "@novogent/api/schemas/memory";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { prettyModel } from "../index.ts";
import { errorCode } from "../voice/problems.ts";
import { useApi } from "./api.ts";
import { usePickerOptions, usePriceFormat } from "./chat-model.ts";
import type { NameOfBot } from "./decisions.ts";

/** The memory Bot's look when memory makes it: a calm blue, apart from the default hues. */
const KEEPER_HUE = 212;

/** The memory Bot memory makes when it is turned on, named in the person's language. */
export function useKeeperDraft() {
  const { t } = useTranslation();
  return () => ({
    name: t("memory.setup.keeperName"),
    role: t("memory.setup.keeperRole"),
    hue: KEEPER_HUE,
  });
}

/** Which Bots a change did not reach, so the person knows to try again; null when it reached all. */
export function useKeptWords(botName: NameOfBot): (failed: string[]) => string | null {
  const { t, i18n } = useTranslation();
  return (failed) =>
    failed.length === 0
      ? null
      : t("memory.setup.kept", {
          count: failed.length,
          names: joinList(failed.map(botName), i18n.language),
        });
}

/** Where a Honcho that Novogent runs could stand: ready, set up already, or what is in its way. */
export function useMemoryHost() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.memory.host.queryOptions(), meta: { ownErrorState: true } });
}

/** The models memory works with, and the address and key its Honcho calls them by. */
export function useMemoryModel() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.memory.model.queryOptions(), meta: { ownErrorState: true } });
}

type HostRun =
  | { step: "check" | "download" | "start" | "wait" | "connect" }
  | { problem: MemoryHostProblem }
  | null;

/**
 * Setting Honcho up on the server's machine and turning memory on with it. `running` is a setup
 * started before this page opened, which it follows again; `onTurnedOn` gets the Bots the change
 * did not reach.
 */
export function useMemoryHostSetup(running: boolean, onTurnedOn: (failed: string[]) => void) {
  const { client } = useApi();
  const queryClient = useQueryClient();
  const keeper = useKeeperDraft();
  const model = useMemoryModel();
  const [run, setRun] = useState<HostRun>(null);
  const following = useRef(false);

  const follow = async () => {
    if (following.current) return;
    following.current = true;
    setRun({ step: "check" });
    try {
      for await (const event of await client.memory.setUpHere({ keeper: keeper() })) {
        if (event.type === "step") setRun({ step: event.step });
        else if (event.type === "failed") setRun({ problem: event.problem });
        else {
          setRun(null);
          onTurnedOn(event.failed);
          await queryClient.invalidateQueries();
        }
      }
    } catch {
      setRun({ problem: "failed" });
    }
    following.current = false;
  };

  const resume = useEffectEvent(() => void follow());
  useEffect(() => {
    if (running) resume();
  }, [running]);

  const ready = Boolean(model.data?.chat && model.data.embedding);
  const step = run && "step" in run ? run.step : null;
  return {
    step,
    problem: run && "problem" in run ? run.problem : null,
    ready: ready && step === null,
    needsModels: !ready && !model.isPending,
    start: () => void follow(),
  };
}

/** The names of memory's two models, and picking the one that reads and writes. */
export function useMemoryModelNames(botId: string, onPicked: () => void) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const options = usePickerOptions(botId);
  const serviceName = (service: string) =>
    options.data?.groups.find((group) => group.service === service)?.name ?? service;
  const save = useMutation(
    orpc.memory.setModel.mutationOptions({
      onSuccess: (next) => {
        queryClient.setQueryData(orpc.memory.model.queryKey(), next);
        tell({
          tone: "success",
          text: t("memory.models.saved", { model: prettyModel(next.chat?.model ?? "") }),
        });
        onPicked();
      },
      onError: () => tell({ tone: "error", text: t("memory.models.saveFailed") }),
    }),
  );
  return {
    named: (choice: ModelChoice | null): string =>
      choice
        ? `${prettyModel(choice.model)} · ${serviceName(choice.service)}`
        : t("memory.models.none"),
    pick: (choice: ModelChoice) => save.mutate({ chat: choice }),
    picking: save.isPending,
  };
}

/** A service's model list changes rarely; reopening the sheet reuses it for a while. */
const CATALOG_STALE_MS = 10 * 60_000;

/**
 * Memory's search model: a connected service, then one of the embedding models it offers. Picking
 * one tries it at the vector size memory uses before it is kept.
 */
export function useEmbeddingPick(botId: string, current: ModelChoice | null, onDone: () => void) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const options = usePickerOptions(botId);
  // A service whose sign-in expired lists no catalog until someone signs in again.
  const groups = (options.data?.groups ?? []).filter((group) => !group.signInExpired);
  const [service, setService] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const picked =
    service ?? current?.service ?? (groups.length === 1 ? (groups[0]?.service ?? null) : null);

  const catalog: UseQueryResult<EmbeddingModels> = useQuery({
    ...orpc.memory.embeddingModels.queryOptions({ input: { service: picked ?? "" } }),
    enabled: picked !== null,
    staleTime: CATALOG_STALE_MS,
    retry: false,
    meta: { ownErrorState: true },
  });
  const save = useMutation(
    orpc.memory.setModel.mutationOptions({
      onSuccess: (next) => {
        queryClient.setQueryData(orpc.memory.model.queryKey(), next);
        tell({
          tone: "success",
          text: t("memory.models.saved", { model: prettyModel(next.embedding?.model ?? "") }),
        });
        onDone();
      },
      onError: (error, input) => {
        const model = prettyModel(input.embedding?.model ?? "");
        const code = errorCode(error);
        if (code === "MEMORY_EMBEDDING_REFUSED")
          setProblem(t("memory.models.embeddingRefused", { model }));
        else if (code === "MEMORY_EMBEDDING_SIZE")
          setProblem(t("memory.models.embeddingSize", { model }));
        else tell({ tone: "error", text: t("memory.models.saveFailed") });
      },
    }),
  );
  return {
    services: groups.map((group) => ({ value: group.service, label: group.name })),
    loading: options.isPending,
    service: picked,
    setService: (next: string) => {
      setService(next);
      setProblem(null);
    },
    problem,
    catalog,
    current: current && current.service === picked ? current.model : null,
    /** The model being tried. */
    saving: save.isPending ? (save.variables.embedding?.model ?? null) : null,
    busy: save.isPending,
    pick: (model: string) => {
      if (!picked || save.isPending) return;
      setProblem(null);
      save.mutate({ embedding: { service: picked, model } });
    },
  };
}

/** The embedding models that match a search, from the cheapest; one without a price comes last. */
export function searchEmbeddings(catalog: EmbeddingModels | null, query: string): EmbeddingModel[] {
  const words = query.trim().toLocaleLowerCase();
  const price = (model: EmbeddingModel) => model.price ?? Number.POSITIVE_INFINITY;
  const cheapest = (a: EmbeddingModel, b: EmbeddingModel) =>
    price(a) === price(b) ? a.name.localeCompare(b.name) : price(a) - price(b);
  return (catalog?.models ?? [])
    .filter(
      (model) =>
        words === "" ||
        model.name.toLocaleLowerCase().includes(words) ||
        model.id.toLocaleLowerCase().includes(words),
    )
    .sort(cheapest);
}

/** What an embedding model costs and how long a text it reads, in one line. */
export function useEmbeddingFacts(): (model: EmbeddingModel) => string {
  const { t, i18n } = useTranslation();
  const money = usePriceFormat();
  return (model) =>
    [
      model.price === null
        ? null
        : model.price === 0
          ? t("models.free")
          : t("memory.models.perMillion", { price: money.format(model.price) }),
      model.context === null
        ? null
        : t("memory.models.reads", { tokens: model.context.toLocaleString(i18n.language) }),
    ]
      .filter((fact) => fact !== null)
      .join(" · ");
}

/** Takes another computer's memory off this installation. */
export function useRemoveLinkedSpace(id: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [removing, setRemoving] = useState(false);
  const remove = async () => {
    setRemoving(true);
    try {
      await client.memory.removeLinkedSpace({ id });
      tell({ text: t("memory.setup.linked.removed") });
      await queryClient.invalidateQueries({ queryKey: orpc.memory.service.key() });
    } catch {
      tell({ tone: "error", text: t("memory.setup.linked.removeFailed") });
    }
    setRemoving(false);
  };
  return { removing, remove: () => void remove() };
}

const EMPTY_SPACE = { label: "", workspace: "", key: "" };

const SPACE_PROBLEMS: Record<string, "keyRefused" | "conflict" | "notReachable"> = {
  MEMORY_KEY_REFUSED: "keyRefused",
  MEMORY_SPACE_CONFLICT: "conflict",
  MEMORY_NOT_REACHABLE: "notReachable",
};

/** Linking another computer's memory by its workspace and key, which stays on the server. */
export function useAddLinkedSpace() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [fields, setFields] = useState(EMPTY_SPACE);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<
    "keyRefused" | "conflict" | "notReachable" | "failed" | null
  >(null);
  const label = fields.label.trim();
  const workspace = fields.workspace.trim();
  const key = fields.key.trim();
  const ready = label !== "" && workspace !== "" && key !== "" && !busy;
  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setProblem(null);
    try {
      await client.memory.addLinkedSpace({ label, workspace, key });
      setFields(EMPTY_SPACE);
      tell({ tone: "success", text: t("memory.setup.linked.added") });
      await queryClient.invalidateQueries({ queryKey: orpc.memory.service.key() });
    } catch (error) {
      setProblem(SPACE_PROBLEMS[errorCode(error) ?? ""] ?? "failed");
    }
    setBusy(false);
  };
  return {
    fields,
    set: (field: keyof typeof fields, value: string) => {
      setFields((all) => ({ ...all, [field]: value }));
      setProblem(null);
    },
    workspaceProblem: problem === "conflict" ? t("memory.setup.linked.conflict") : null,
    keyProblem: problem === "keyRefused" ? t("memory.setup.linked.keyRefused") : null,
    failure:
      problem === "notReachable" || problem === "failed"
        ? t(`memory.setup.linked.${problem}`)
        : null,
    ready,
    busy,
    submit: () => void submit(),
  };
}
