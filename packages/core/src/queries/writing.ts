import type {
  Learned,
  LearnRefusal,
  Mailbox,
  SentMailTrouble,
} from "@novogent/api/schemas/writing-style";
import { SENT_MAIL_BATCH, SENT_MAIL_MOST } from "@novogent/api/schemas/writing-style";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "./api.ts";
import { useUnsaved } from "./unsaved.ts";

/** How often the page looks while a reading runs. */
const READING_MS = 3_000;

const TROUBLE = {
  signIn: "readyJobs.style.trouble.signIn",
  unreadable: "readyJobs.style.trouble.unreadable",
  account: "readyJobs.style.trouble.account",
  signedOut: "readyJobs.style.trouble.signedOut",
  model: "readyJobs.style.trouble.model",
  interrupted: "readyJobs.style.trouble.interrupted",
} as const satisfies Record<SentMailTrouble, string>;

const REFUSED = {
  held: "readyJobs.style.refused.held",
  busy: "readyJobs.style.refused.busy",
  mailbox: "readyJobs.style.refused.mailbox",
  limit: "readyJobs.style.refused.limit",
} as const satisfies Record<LearnRefusal, string>;

/** What was learned, in the order the page shows it: what waits for the person before what they kept. */
const KINDS = ["answer", "tone", "rule"] as const;

/** The reader's page about how they write: their own words and what was learned from their mail. */
export function useWritingPage() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const page = useQuery({
    ...orpc.style.page.queryOptions(),
    refetchInterval: ({ state }) =>
      state.data?.learning?.state === "reading" ? READING_MS : false,
    meta: { ownErrorState: true },
  });
  const [typed, setTyped] = useUnsaved<string>("writing-style");
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.style.page.key() });
  const shared = {
    onError: () => tell({ tone: "error" as const, text: t("readyJobs.style.failed") }),
    onSettled: refresh,
  };
  const started = ({ refused }: { refused: LearnRefusal | null }) => {
    if (refused) tell({ tone: "error", text: t(REFUSED[refused]) });
  };
  const save = useMutation({
    mutationFn: (lines: string) => client.style.save({ lines }),
    onSuccess: async (_saved, lines) => {
      tell({ text: t("readyJobs.style.saved") });
      await refresh();
      // Words typed while it saved are not saved yet.
      setTyped((now) => (now === lines ? null : now));
    },
    ...shared,
  });
  const learn = useMutation({
    mutationFn: (wish: Parameters<typeof client.style.learn>[0]) => client.style.learn(wish),
    onSuccess: started,
    ...shared,
  });
  const learnMore = useMutation({
    mutationFn: () => client.style.learnMore(),
    onSuccess: started,
    ...shared,
  });
  const keep = useMutation({
    mutationFn: (item: Parameters<typeof client.style.keep>[0]) => client.style.keep(item),
    ...shared,
  });
  const keepAll = useMutation({
    mutationFn: (ids: string[]) => client.style.keepAll({ ids }),
    ...shared,
  });
  const drop = useMutation({ mutationFn: (id: string) => client.style.drop({ id }), ...shared });
  const forget = useMutation({
    mutationFn: () => client.style.forget(),
    onSuccess: () => tell({ text: t("readyJobs.style.forgotten") }),
    ...shared,
  });

  const learning = page.data?.learning ?? null;
  const learned = page.data?.learned ?? [];
  const trouble = learning?.state === "failed" ? learning.trouble : null;
  return {
    pending: page.isPending,
    failed: page.isError,
    retry: () => void page.refetch(),
    lines: page.data?.lines ?? "",
    /** The person's own words as they stand in the field, and typing there. */
    typed: typed ?? page.data?.lines ?? "",
    type: setTyped,
    learning,
    /** Whether the person said yes to a reading before, so there is something to forget. */
    begun:
      learned.length > 0 ||
      learning?.state === "reading" ||
      learning?.state === "read" ||
      learning?.state === "failed",
    trouble: trouble && t(TROUBLE[trouble]),
    groups: KINDS.map((kind) => ({
      kind,
      items: learned
        .filter((item) => item.kind === kind)
        .toSorted((a, b) => Number(a.kept) - Number(b.kept)),
    })).filter(({ items }) => items.length > 0),
    /** The lines and answers on the page that "Keep all" would keep. */
    waiting: learned
      .filter((item: Learned) => !item.kept && item.kind !== "rule")
      .map(({ id }) => id),
    limits: { count: SENT_MAIL_BATCH, most: SENT_MAIL_MOST },
    save,
    learn,
    learnMore,
    keep,
    keepAll,
    drop,
    forget,
  };
}

const keyOf = ({ botId, accountId }: Mailbox) => `${botId}\n${accountId}`;

/** The choice before a reading: which mailbox, and which of its conversations. */
export function useMailboxChoice() {
  const { orpc } = useApi();
  const [picked, setPicked] = useState<string | null>(null);
  const [by, setBy] = useState<"label" | "search">("label");
  const [labelId, setLabel] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const found = useQuery({
    ...orpc.style.mailboxes.queryOptions(),
    meta: { ownErrorState: true },
  });
  const all = found.data?.mailboxes ?? [];
  const own = all.filter(({ stands }) => stands === "own");
  const mailbox = own.find((each) => keyOf(each) === picked) ?? own[0] ?? null;
  const labels = useQuery({
    ...orpc.style.labels.queryOptions({
      input: { botId: mailbox?.botId ?? "", accountId: mailbox?.accountId ?? "" },
    }),
    enabled: mailbox !== null && by === "label",
    retry: false,
    meta: { ownErrorState: true },
  });
  const listed = labels.data?.labels ?? [];
  const label = listed.find(({ id }) => id === labelId) ?? null;
  const scope =
    by === "label"
      ? label && { kind: "label" as const, id: label.id, name: label.name }
      : words.trim().length >= 2
        ? { kind: "search" as const, words: words.trim() }
        : null;
  return {
    pending: found.isPending,
    failed: found.isError,
    retry: () => void found.refetch(),
    connects: found.data?.connects ?? false,
    /** Whether some Bots' accounts could not be read, so that one may be missing. */
    unread: (found.data?.unread.length ?? 0) > 0,
    own: own.map((each) => ({ ...each, key: keyOf(each) })),
    /** The first one that is no use yet says what to do about it, one of the reader's own before others. */
    other:
      all.find(({ stands }) => stands === "signIn" || stands === "nameless") ??
      all.find(({ stands }) => stands === "notOwn") ??
      null,
    mailbox: mailbox && { ...mailbox, key: keyOf(mailbox) },
    pickMailbox: (key: string) => {
      setPicked(key);
      setLabel(null);
    },
    by,
    setBy,
    labels: {
      pending: labels.isPending,
      failed: labels.isError || Boolean(labels.data?.trouble),
      retry: () => void labels.refetch(),
      listed,
      value: label?.id ?? null,
      pick: setLabel,
    },
    words,
    setWords,
    /** What to read, once everything is chosen. */
    wish: mailbox && scope && { botId: mailbox.botId, accountId: mailbox.accountId, scope },
  };
}

/** The one-time offer beside a mailbox the reader signed in to; null once they answered it. */
export function useLearningOffer(botId: string, enabled: boolean) {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const page = useQuery({
    ...orpc.style.page.queryOptions(),
    enabled,
    meta: { ownErrorState: true },
  });
  const open = page.data?.learning === null || page.data?.learning?.state === "offered";
  const found = useQuery({
    ...orpc.style.mailboxes.queryOptions(),
    enabled: enabled && open,
    meta: { ownErrorState: true },
  });
  const decline = useMutation({
    mutationFn: () => client.style.decline(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: orpc.style.page.key() }),
  });
  const own = found.data?.mailboxes.some((each) => each.botId === botId && each.stands === "own");
  if (!enabled || !open || !own) return null;
  return { declining: decline.isPending, decline: () => decline.mutate() };
}
