import type { SettingChoice, OfferOutcome } from "@novogent/api/schemas/settings-offers";
import type { ScanStart } from "@novogent/api/schemas/scan-requests";
import type { SecretOutcome } from "@novogent/api/schemas/secret-requests";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useContext, useEffect, useState } from "react";

import {
  EMPTY_OFFER_DRAFT,
  offerCardView,
  offerChoices,
  scanCardView,
  secretCardView,
  secretValuesReady,
  telegramActive,
  whatsAppActive,
  type OfferDraft,
} from "../index.ts";
import { useApi } from "./api.ts";
import { SnapshotsContext } from "./chat-restore.ts";

/** One request of a Bot by where it asked: its chat, a topic of it, and the call in the turn. */
export interface RequestAt {
  botId: string;
  topic: string | null;
  callId: string;
}

/** How often and how long a card looks for a request Hermes has not stored yet. */
export const LOOK_EVERY_MS = 2000;
export const LOOKS = 15;
/** How often a running link is read, as the messaging pages read it. */
const FOLLOW_EVERY_MS = 1500;

/**
 * A Bot's request for a secret. What is typed stays in this hook until it is sent, goes to the
 * server with the person's own sign-in and is then dropped; the Bot hears only how it went.
 */
export function useSecretRequest({ botId, topic, callId }: RequestAt) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const input = { botId, topic, callId };
  const request = useQuery({
    ...orpc.secrets.request.queryOptions({ input }),
    refetchInterval: (query) =>
      query.state.data?.state === "missing" && query.state.dataUpdateCount < LOOKS
        ? LOOK_EVERY_MS
        : false,
    meta: { ownErrorState: true },
  });
  const revision = request.data?.state === "waiting" ? request.data.revision : null;
  const [entry, setEntry] = useState<{ revision: string; values: Record<string, string> } | null>(
    null,
  );
  const values = entry?.revision === revision ? entry.values : {};
  const [outcome, setOutcome] = useState<SecretOutcome | null>(null);
  const send = useMutation({
    mutationFn: (submission: { revision: string; values: Record<string, string> }) =>
      client.secrets.submit({ ...input, ...submission }),
    // A finished mutation keeps what it sent; nothing of it stays once the answer is in.
    gcTime: 0,
    onSuccess: (result) => {
      setOutcome(result);
      if (result.outcome !== "done")
        void queryClient.invalidateQueries({ queryKey: orpc.secrets.request.queryKey({ input }) });
    },
    onError: () => {
      void request.refetch();
      tell({ tone: "error", text: t("asks.request.failed") });
    },
    onSettled: () => {
      setEntry(null);
      send.reset();
    },
  });
  const view = secretCardView(request.data, outcome);
  const ready = view.kind === "form" && secretValuesReady(view.fields, values);
  return {
    view,
    valueOf: (name: string) => values[name] ?? "",
    type: (name: string, value: string) => {
      if (revision) setEntry({ revision, values: { ...values, [name]: value } });
    },
    ready,
    busy: send.isPending,
    send: () => {
      if (revision && ready && !send.isPending) send.mutate({ revision, values });
    },
  };
}

/** The settings a Bot offers: its suggestions, what the person changed, and the answer. */
export function useOfferRequest({ botId, topic, callId }: RequestAt) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const input = { botId, topic, callId };
  const offer = useQuery({
    ...orpc.offers.request.queryOptions({ input }),
    refetchInterval: (query) =>
      query.state.data?.state === "missing" && query.state.dataUpdateCount < LOOKS
        ? LOOK_EVERY_MS
        : false,
    meta: { ownErrorState: true },
  });
  const [draft, setDraft] = useState<OfferDraft>(EMPTY_OFFER_DRAFT);
  const [outcome, setOutcome] = useState<OfferOutcome | null>(null);
  const answer = useMutation({
    mutationFn: (sent: { revision: string; choices: SettingChoice[] | null }) =>
      client.offers.answer({ ...input, ...sent }),
    onSuccess: (result) => {
      setOutcome(result);
      void queryClient.invalidateQueries({ queryKey: orpc.offers.request.queryKey({ input }) });
      void queryClient.invalidateQueries({ queryKey: orpc.setup.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.company.policy.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.botAdmin.key() });
    },
    onError: () => {
      void offer.refetch();
      tell({ tone: "error", text: t("asks.offer.failed") });
    },
  });
  const view = offerCardView(offer.data, outcome);
  const choices = view.kind === "form" ? offerChoices(view.suggested, draft) : null;
  const send = (sent: SettingChoice[] | null) => {
    if (view.kind === "form" && !answer.isPending)
      answer.mutate({ revision: view.revision, choices: sent });
  };
  return {
    view,
    draft,
    /** What would be applied; null while an amount cannot be read. */
    choices,
    choose: (choice: SettingChoice) =>
      setDraft((before) => ({
        ...before,
        choices: { ...before.choices, [choice.setting]: choice },
      })),
    spend: (spend: string) => setDraft((before) => ({ ...before, spend })),
    busy: answer.isPending,
    apply: () => {
      if (choices) send(choices);
    },
    decline: () => send(null),
  };
}

/**
 * A Bot's request to scan a code with a phone. The person starts the link with their own sign-in
 * and the code is read live from the messaging setups, so it is on their screen only. `ticking`
 * says the clock `viewAt` takes must run; `failure` words a refusal of the messaging setups.
 */
export function useScanRequest(
  { botId, topic, callId }: RequestAt,
  failure: (error: unknown, fallback: "start" | "read") => string,
) {
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const input = { botId, topic, callId };
  const request = useQuery({
    ...orpc.scans.request.queryOptions({ input }),
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.state === "missing")
        return query.state.dataUpdateCount < LOOKS ? LOOK_EVERY_MS : false;
      return data?.state === "open" && data.following ? LOOK_EVERY_MS : false;
    },
    meta: { ownErrorState: true },
  });
  const open = request.data?.state === "open" ? request.data : null;
  const setupsInput = { botId: open?.botId ?? botId, watching: true };
  // An owner's screen reads the code as the messaging pages do; reading it keeps a WhatsApp code
  // alive. A link that ended needs no reading until the person starts another.
  const reading = open !== null && open.allowed && (open.following || open.ended === null);
  const setups = useQuery({
    ...orpc.messaging.setups.queryOptions({ input: setupsInput }),
    enabled: reading,
    refetchInterval: (query) =>
      open?.following ||
      whatsAppActive(query.state.data?.whatsapp) ||
      telegramActive(query.state.data?.telegram)
        ? FOLLOW_EVERY_MS
        : false,
    meta: { ownErrorState: true },
  });
  const [started, setStarted] = useState<ScanStart["outcome"] | null>(null);
  const start = useMutation({
    mutationFn: (revision: string) => client.scans.start({ ...input, revision }),
    retry: false,
    onSuccess: (result) => setStarted(result.outcome),
    onError: (error) => tell({ tone: "error", text: failure(error, "start") }),
    onSettled: async () => {
      // Even if the reply was lost, a new link may have replaced the old code.
      queryClient.removeQueries({
        queryKey: orpc.messaging.setups.queryKey({ input: setupsInput }),
      });
      await queryClient.refetchQueries({ queryKey: orpc.scans.request.queryKey({ input }) });
    },
  });
  const unread = request.isError ? request : reading && setups.isError ? setups : null;
  return {
    /** The Bot the link is for, once the request is read. */
    linkedId: open?.botId ?? null,
    ticking:
      open?.following === true ||
      whatsAppActive(setups.data?.whatsapp) ||
      telegramActive(setups.data?.telegram),
    /** Why nothing can be shown, and the way to read it again. */
    problem: unread
      ? { message: failure(unread.error, "read"), retry: () => void unread.refetch() }
      : null,
    viewAt: (now: number) => scanCardView(request.data, setups.data, started, now),
    busy: start.isPending,
    start: () => {
      if (open) start.mutate(open.revision);
    },
  };
}

/** Each kind of request a person answers on their own device. */
export type RequestKind = "scans" | "secrets" | "offers";

/**
 * Reads a request again when the chat's line says how it ended: the line arrives once Hermes has
 * stored the turn that told the Bot, which is after a card may have read its request.
 */
export function useRequestEnd({
  request,
  call,
  outcome,
}: {
  request: RequestKind;
  call: string;
  outcome: string;
}): void {
  const chat = useContext(SnapshotsContext);
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const botId = chat?.botId;
  const topic = chat?.topic;
  useEffect(() => {
    if (botId === undefined || topic === undefined) return;
    const input = { botId, topic, callId: call };
    const queryKey = {
      scans: () => orpc.scans.request.queryKey({ input }),
      secrets: () => orpc.secrets.request.queryKey({ input }),
      offers: () => orpc.offers.request.queryKey({ input }),
    }[request]();
    if (queryClient.getQueryState(queryKey)?.status === "success")
      void queryClient.invalidateQueries({ queryKey });
  }, [orpc, queryClient, request, botId, topic, call, outcome]);
}
