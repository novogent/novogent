import {
  COLLEAGUES_MAX,
  DECLINE_MAX,
  DUE_MAX_MS,
  DUE_MIN_MS,
  WRITE_UP_MAX,
  type ReceivedRequest,
  type SentRequest,
} from "@novogent/api/schemas/colleagues";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";

import { asQuote, dayKey, dayStart } from "../index.ts";
import {
  hasReminder,
  lastReply,
  proposedDay,
  requestMessage,
  requestSummary,
  toAnswer,
} from "../company/colleagues.ts";
import type { MarkMessage } from "../react/use-bot-chat.ts";
import { useApi } from "./api.ts";
import { errorCodeOf } from "./error-key.ts";
import { toggled } from "./group-people.ts";
import { useRefreshTopics } from "./topics.ts";

const NONE: never[] = [];
/** How often a Bot's topic is read again while its reply is awaited. */
const AWAITED_MS = 4_000;
/** The end of a working day, which a new request proposes. */
const DUE_MINUTES = 17 * 60;

/** Opens a topic of a Bot. */
export type OpenTopic = (place: { botId: string; topic: string }) => void;

function useRefreshRequests(): () => Promise<void> {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: orpc.colleagues.key() }),
    [orpc, queryClient],
  );
}

/** The people the reader can ask; empty for whoever has the workspace to themselves. */
export function useColleagues() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.colleagues.people.queryOptions(), meta: { ownErrorState: true } });
}

/** What colleagues ask of the person: `open` waits for them, `settled` is what they answered. */
export function useAskedOfMe(): {
  open: ReceivedRequest[];
  settled: ReceivedRequest[];
  failed: boolean;
  reread: () => void;
} {
  const { orpc } = useApi();
  const list = useQuery({
    ...orpc.colleagues.received.queryOptions(),
    meta: { ownErrorState: true },
  });
  const all = list.data?.requests ?? NONE;
  const readAt = list.dataUpdatedAt;
  const { isError: failed, refetch } = list;
  return useMemo(
    () => ({
      failed,
      reread: () => void refetch(),
      open: all.filter((request) => toAnswer(request, readAt)),
      settled: all.filter(({ state }) => state === "answered" || state === "declined"),
    }),
    [all, readAt, failed, refetch],
  );
}

/** The person's own requests, the newest first. */
export function useSentRequests() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.colleagues.sent.queryOptions(), meta: { ownErrorState: true } });
}

/** A new request to colleagues: who, what, what their Bots do and until when. */
export function useAskColleagues(onAsked: (request: SentRequest) => void) {
  const { t } = useTranslation();
  const { client } = useApi();
  const refresh = useRefreshRequests();
  const people = useColleagues();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [day, setDay] = useState(() => proposedDay(dayKey(Date.now())));
  const [minutes, setMinutes] = useState(DUE_MINUTES);
  const [failure, setFailure] = useState<string | null>(null);
  const everyone = people.data?.people ?? NONE;
  const asked = everyone.flatMap(({ id }) => (picked.has(id) ? [id] : []));
  const due = dayStart(day, undefined, Math.floor(minutes / 60)) + (minutes % 60) * 60_000;
  const send = useMutation({
    mutationFn: () =>
      client.colleagues.ask({
        people: asked,
        title: title.trim(),
        prompt: prompt.trim(),
        due: new Date(due).toISOString(),
      }),
    onSuccess: onAsked,
    onError: (error) =>
      setFailure(
        t(errorCodeOf(error) === "CONFLICT" ? "colleagues.ask.tooMany" : "colleagues.ask.failed"),
      ),
    onSettled: refresh,
  });
  return {
    people,
    picked,
    toggle: (id: string) => setPicked((prior) => toggled(prior, id)),
    all: asked.length > 0 && asked.length === everyone.length,
    pickAll: (on: boolean) => setPicked(new Set(on ? everyone.map(({ id }) => id) : [])),
    title,
    setTitle,
    prompt,
    setPrompt,
    day,
    setDay,
    minutes,
    setMinutes,
    /** Whoever has not answered is reminded a day before; a request due soon has no reminder. */
    reminds: hasReminder({ due, at: Date.now() }),
    failure,
    busy: send.isPending,
    /** Sends it, or says what is missing. */
    start: () => {
      if (send.isPending) return;
      const missing =
        asked.length === 0
          ? t("colleagues.ask.noPeople")
          : asked.length > COLLEAGUES_MAX
            ? t("colleagues.ask.manyPeople", { most: COLLEAGUES_MAX })
            : !title.trim() || !prompt.trim()
              ? t("colleagues.ask.noWords")
              : due < Date.now() + DUE_MIN_MS
                ? t("colleagues.ask.tooSoon")
                : due > Date.now() + DUE_MAX_MS
                  ? t("colleagues.ask.tooFar", { days: DUE_MAX_MS / 86_400_000 })
                  : null;
      setFailure(missing);
      if (!missing) send.mutate();
    },
  };
}

/** Withdraws a request, with Undo, and has a Bot write its answers up in a new topic. */
export function useSentRequest(
  request: SentRequest,
  { mark, open }: { mark: MarkMessage; open: OpenTopic },
) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const refresh = useRefreshRequests();
  const refreshTopics = useRefreshTopics();
  const topic = useRef<{ botId: string; topic: string } | null>(null);
  const summary = requestSummary(request, (key, values) => t(key, values ?? {}));
  const words = [t("colleagues.writeUp.message"), asQuote(summary)].join("\n\n");
  const failed = () => tell({ tone: "error", text: t("colleagues.failed") });
  const put = (withdrawn: boolean) => client.colleagues.withdraw({ id: request.id, withdrawn });
  const withdraw = useMutation({
    mutationFn: put,
    onSuccess: ({ withdrawn }) =>
      tell(
        withdrawn
          ? {
              text: t("colleagues.withdrawn"),
              action: {
                label: t("company.cards.undo"),
                onPress: () => void put(false).catch(failed).finally(refresh),
              },
            }
          : { text: t("colleagues.restored") },
      ),
    onError: failed,
    onSettled: refresh,
  });
  const writeUp = useMutation({
    mutationFn: async (botId: string) => {
      const kept = topic.current;
      const place =
        kept?.botId === botId ? kept : { botId, topic: (await client.topics.create({ botId })).id };
      topic.current = place;
      await client.bots.send({
        ...place,
        text: words,
        ...(await mark(place)),
      });
      return place;
    },
    onSuccess: (place) => {
      topic.current = null;
      void refreshTopics(place.botId);
      open(place);
    },
    onError: failed,
  });
  return {
    summary,
    /** The answers are longer than one message to a Bot may be. */
    tooLong: words.length > WRITE_UP_MAX,
    withdraw: withdraw.mutate,
    writeUp: writeUp.mutate,
    busy: withdraw.isPending || writeUp.isPending,
  };
}

/**
 * Hands a colleague's request to the Bot the person picked: a new topic of their own starts with
 * the words as they left them. A next try uses the topic already made and never sends twice.
 */
export function useAcceptRequest(
  request: ReceivedRequest,
  { mark, open }: { mark: MarkMessage; open: OpenTopic },
) {
  const { t } = useTranslation();
  const { client } = useApi();
  const refresh = useRefreshRequests();
  const refreshTopics = useRefreshTopics();
  const made = useRef<{ botId: string; topic: string; sent: boolean } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const accept = useMutation({
    mutationFn: async ({ botId, prompt }: { botId: string; prompt: string }) => {
      const before = made.current;
      const kept =
        before?.botId === botId
          ? before
          : { botId, topic: (await client.topics.create({ botId })).id, sent: false };
      made.current = kept;
      const place = { botId, topic: kept.topic };
      if (!kept.sent) {
        await client.bots.send({
          ...place,
          text: requestMessage(request, prompt, (key, values) => t(key, values ?? {})),
          ...(await mark(place)),
        });
        kept.sent = true;
      }
      await client.colleagues.accept({ id: request.id, ...place });
      return place;
    },
    onMutate: () => setFailure(null),
    onSuccess: (place) => {
      void refreshTopics(place.botId);
      open(place);
    },
    onError: (error) =>
      setFailure(
        t(
          made.current?.sent && errorCodeOf(error) === "NOT_FOUND"
            ? "colleagues.gone"
            : "colleagues.accept.failed",
        ),
      ),
    onSettled: refresh,
  });
  return { failure, busy: accept.isPending, start: accept.mutate };
}

/** Sends an answer, says no, and takes either back. */
export function useAnswerRequest(request: ReceivedRequest, onDone?: () => void) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const refresh = useRefreshRequests();
  const { id, from } = request;
  const failed = (error: unknown) =>
    tell({
      tone: "error",
      text: t(errorCodeOf(error) === "NOT_FOUND" ? "colleagues.gone" : "colleagues.failed"),
    });
  const undo = {
    label: t("company.cards.undo"),
    onPress: () => void client.colleagues.takeBack({ id }).catch(failed).finally(refresh),
  };
  const share = useMutation({
    mutationFn: (text: string) => client.colleagues.share({ id, text }),
    onSuccess: () => {
      onDone?.();
      tell({ text: t("colleagues.answer.sent", { name: from.name }), action: undo });
    },
    onError: failed,
    onSettled: refresh,
  });
  const decline = useMutation({
    mutationFn: (word: string) =>
      client.colleagues.decline({ id, text: word.trim().slice(0, DECLINE_MAX) || undefined }),
    onSuccess: () => {
      onDone?.();
      tell({ text: t("colleagues.decline.done", { name: from.name }), action: undo });
    },
    onError: failed,
    onSettled: refresh,
  });
  const takeBack = useMutation({
    mutationFn: () => client.colleagues.takeBack({ id }),
    onSuccess: () => tell({ text: t("colleagues.answer.takenBack", { name: from.name }) }),
    onError: failed,
    onSettled: refresh,
  });
  return {
    share: share.mutate,
    decline: decline.mutate,
    takeBack: takeBack.mutate,
    busy: share.isPending || decline.isPending || takeBack.isPending,
  };
}

/**
 * The answer to a request before the person sends it. It starts with what they sent before, or the
 * Bot's last words in the request's topic as they stand now, until the person changes them. It stays
 * on their device: the server hears nothing before Send.
 */
export function useOwnAnswer({ botId, topic, text: sent }: ReceivedRequest) {
  const { client, orpc } = useApi();
  const place = botId !== null && topic !== null && sent === null ? { botId, topic } : null;
  const reply = useQuery({
    queryKey: [...orpc.colleagues.key(), "reply", place],
    queryFn: async ({ signal }) => {
      if (!place) return { text: null, working: false };
      const [page, topics] = await Promise.all([
        client.bots.history({ ...place, limit: 30 }, { signal }),
        client.topics.list({ botId: place.botId }, { signal }),
      ]);
      const working = topics.some(({ id, running }) => id === place.topic && running);
      return { text: working ? null : lastReply(page.items), working };
    },
    enabled: place !== null,
    staleTime: 0,
    // Opened again, the box never shows words the Bot has replaced since.
    gcTime: 0,
    refetchInterval: ({ state }) => (state.data?.text ? false : AWAITED_MS),
    meta: { ownErrorState: true },
  });
  const [own, setOwn] = useState<string | null>(sent);
  const written = reply.data?.text ?? null;
  return {
    text: own ?? written ?? "",
    change: setOwn,
    /** The Bot still works on it. */
    working: reply.data?.working ?? false,
    /** The words in the box are the Bot's as it wrote them. */
    fromBot: written !== null && (own === null || own === written),
  };
}
