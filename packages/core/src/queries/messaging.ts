import {
  type AllowedPerson,
  type ChannelId,
  type ChannelSetups,
  type MessagingOverview,
  telegramTokenSchema,
} from "@novogent/api/schemas/messaging";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
  CHANNEL_NAMES,
  channelIssue,
  type ChannelStatus,
  channelStatus,
  messagingTileNote,
  overviewPollMs,
  type PersonName,
  personName,
  telegramActive,
  useChannelSetups,
  whatsAppActive,
} from "../messaging/index.ts";
import { useApi } from "./api.ts";
import { useWaitingRequests } from "./waiting-requests.ts";

/** The time now, ticking every second while `active`. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

/** Status lines and person names in the interface language. */
export function useMessagingWords() {
  const { t } = useTranslation();
  const status = (line: ChannelStatus) =>
    "values" in line ? t(line.key, line.values) : t(line.key);
  const person = (name: PersonName) => ("name" in name ? name.name : t(name.key, name.values));
  return {
    status,
    channel: (channel: Parameters<typeof channelStatus>[0]) =>
      status(channelStatus(channel).status),
    person: (who: Parameters<typeof personName>[0]) => person(personName(who)),
  };
}

/** The Bot page's Messaging tile: "On", "Off", "Waiting" for a Telegram code, "Linking" WhatsApp. */
export function useMessagingNote(botId: string): { label: string; note?: string; live?: boolean } {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const overview = useQuery({
    ...orpc.messaging.overview.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const setups = useQuery({
    ...orpc.messaging.setups.queryOptions({ input: { botId, watching: false } }),
    meta: { ownErrorState: true },
  });
  const label = t("messaging.tile.label");
  if (overview.isError || setups.isError) return { label, note: t("messaging.tile.error") };
  if (!overview.data) return { label };
  const note = messagingTileNote(overview.data, setups.data);
  return { label, note: t(note.key), live: note.live };
}

/** Telegram's or WhatsApp's line in the list: a setup under way first, then how it stands. */
export function useChannelLine(overview: MessagingOverview, setups: ChannelSetups | null) {
  const { t } = useTranslation();
  const words = useMessagingWords();
  return (id: ChannelId): string => {
    if (id === "telegram" && telegramActive(setups?.telegram)) return t("messaging.tile.waiting");
    if (id === "whatsapp" && whatsAppActive(setups?.whatsapp)) return t("messaging.tile.linking");
    const phase = id === "telegram" ? setups?.telegram?.phase : setups?.whatsapp?.phase;
    if (phase === "failed" || phase === "expired") return t("messaging.tile.unfinished");
    return words.channel(overview.channels[id]);
  };
}

/** A Bot's messaging page: its channels, the setups under way, and who writes or asks to. */
export function useBotMessaging(botId: string) {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const overview = useQuery({
    ...orpc.messaging.overview.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    refetchInterval: (query) => overviewPollMs(query.state.data),
  });
  const canManage = overview.data?.canManage === true;
  const setups = useChannelSetups({
    client,
    botId,
    enabled: canManage,
    onDone: () => {
      void queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
      void queryClient.invalidateQueries({
        queryKey: orpc.messaging.setups.key({ input: { botId } }),
      });
    },
  });
  const waiting = useWaitingRequests(botId);
  const people = useQuery({
    ...orpc.messaging.people.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    enabled: canManage,
  });
  return {
    overview,
    canManage,
    setups,
    peopleFailed: canManage && people.isError,
    rereadPeople: () => void people.refetch(),
    allowed: people.isError ? [] : (people.data?.allowed ?? []),
    // Someone let in joins the list of who can write.
    access: {
      ...waiting,
      allow: async (request: Parameters<typeof waiting.allow>[0]) => {
        const result = await waiting.allow(request);
        void people.refetch();
        return result;
      },
    },
  };
}

/**
 * An action that asks once before it changes something a press cannot take back. `onConfirm`
 * resolves when done and rejects when nothing changed; `failed` is said for a failure without words
 * of its own.
 */
export function useAskOnce(onConfirm: () => Promise<void>, failed: string) {
  const { t } = useTranslation();
  const [step, setStep] = useState<"closed" | "asking" | "working" | { problem: string }>("closed");
  const close = () => setStep("closed");
  return {
    asking: step !== "closed",
    busy: step === "working",
    problem: typeof step === "object" ? step.problem : null,
    open: () => setStep("asking"),
    close,
    /** Runs the action; `then` once it worked and the question is closed. */
    run: (then?: () => void) => {
      setStep("working");
      onConfirm().then(
        () => {
          close();
          then?.();
        },
        (error: unknown) => {
          const issue = channelIssue(error);
          setStep({ problem: issue ? t(issue) : failed });
        },
      );
    },
  };
}

/** Starts Hermes's messaging and restarts it, for the superadmin. */
export function useMessagingGateway(botId: string) {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const reread = () => queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
  return {
    reread,
    start: async () => {
      const { running } = await client.messaging.startGateway({ botId });
      await reread();
      if (!running) throw new Error("messaging did not start");
    },
    restart: async () => {
      await client.messaging.restartGateway({ botId });
    },
  };
}

/** Hermes's own check of a channel, said in words. */
export function useChannelCheck(botId: string, channel: string, name: string) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const check = useMutation(
    orpc.messaging.check.mutationOptions({
      // A check of email can set right what kept every mail out.
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() }),
    }),
  );
  return {
    checking: check.isPending,
    check: () => check.mutate({ botId, channel }),
    said: check.isError
      ? t(channelIssue(check.error) ?? "messaging.check.failed")
      : check.data
        ? t(`messaging.check.${check.data.verdict}`, { name })
        : null,
  };
}

/** Turns Telegram or WhatsApp off for a Bot. */
export function useTurnOffChannel({
  botId,
  name,
  channel,
  onTurnedOff,
}: {
  botId: string;
  name: string;
  channel: ChannelId;
  onTurnedOff: () => void;
}): () => Promise<void> {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return async () => {
    await client.messaging.turnOff({ botId, channel });
    tell({ text: t("messaging.turnOff.done", { name, channel: CHANNEL_NAMES[channel] }) });
    await queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
    onTurnedOff();
  };
}

/**
 * Somebody who may write to the Bot, and taking them off in two presses, since they would have to
 * ask all over again.
 */
export function useAllowedPerson(botId: string, name: string, person: AllowedPerson) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const who = useMessagingWords().person(person);
  const [sure, setSure] = useState(false);
  const remove = useMutation(
    orpc.messaging.revoke.mutationOptions({
      onSuccess: () => {
        tell({ text: t("messaging.people.removed", { person: who, name }) });
        void queryClient.invalidateQueries({
          queryKey: orpc.messaging.people.key({ input: { botId } }),
        });
      },
      onError: (error) => {
        setSure(false);
        tell({
          tone: "error",
          text: t(channelIssue(error) ?? "messaging.people.removeFailed", { person: who }),
        });
      },
    }),
  );
  useEffect(() => {
    if (!sure) return;
    const timer = setTimeout(() => setSure(false), 3500);
    return () => clearTimeout(timer);
  }, [sure]);
  return {
    who,
    sure,
    busy: remove.isPending,
    leave: () => setSure(false),
    press: () => {
      if (!sure) return setSure(true);
      remove.mutate({ botId, platform: person.platform, userId: person.userId });
    },
  };
}

type TokenProblem =
  | "messaging.telegram.tokenInvalid"
  | "messaging.telegram.tokenRefused"
  | "messaging.telegram.tokenFailed"
  | ReturnType<typeof channelIssue>;

/** A BotFather token the person has already: it goes to Hermes and nowhere else. */
export function useTelegramToken(botId: string, name: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  const [problem, setProblem] = useState<TokenProblem>(null);
  const [saving, setSaving] = useState(false);
  const close = () => {
    setOpen(false);
    setToken("");
    setProblem(null);
  };
  const save = async () => {
    if (saving) return;
    const parsed = telegramTokenSchema.safeParse(token);
    if (!parsed.success) {
      setProblem("messaging.telegram.tokenInvalid");
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const result = await client.messaging.telegramLink({ botId, token: parsed.data });
      if (!result.ok) {
        setProblem("messaging.telegram.tokenRefused");
        return;
      }
      close();
      tell({
        text:
          result.restart === "needed"
            ? t("messaging.restart.body")
            : t("messaging.telegram.tokenSaved", { name }),
      });
      await queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
    } catch (error) {
      setProblem(channelIssue(error, true) ?? "messaging.telegram.tokenFailed");
    } finally {
      setSaving(false);
    }
  };
  return {
    open,
    show: () => setOpen(true),
    close,
    token,
    setToken: (next: string) => {
      setToken(next);
      setProblem(null);
    },
    problem: problem ? t(problem) : null,
    /** The token itself is wrong, as opposed to not saved. */
    invalid:
      problem === "messaging.telegram.tokenInvalid" ||
      problem === "messaging.telegram.tokenRefused",
    saving,
    save: () => void save(),
  };
}

/** Whether a code takes longer than usual: the first link downloads WhatsApp's bridge. */
export function useSlowCode(waiting: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(timer);
  }, [waiting]);
  return slow;
}
