import { fileRefKey } from "@novogent/api/schemas/file-ref";
import type { LookoutDepth } from "@novogent/api/schemas/lookout";
import { failureFix, type TurnFailure } from "@novogent/api/schemas/turn-failure";
import { viewDataProblem } from "@novogent/api/schemas/views";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  type CodeToken,
  dateFormat,
  type FrameSend,
  highlightCode,
  viewVersionAt,
  type ViewUse,
} from "../index.ts";
import { useApi } from "./api.ts";

// What the parts of a chat message read and do, whichever app draws them.

/**
 * A code block's coloured runs once the highlighter has them, and the code after them; null while
 * all of it shows plain. While a reply streams, the runs of the code seen so far stay coloured and
 * the newer tail shows plain until the next pass.
 */
export function useHighlightedCode(
  lang: string,
  code: string,
): { tokens: CodeToken[]; rest: string } | null {
  const [done, setDone] = useState<{ code: string; tokens: CodeToken[] } | null>(null);
  useEffect(() => {
    let live = true;
    void highlightCode(lang, code).then(
      (tokens) => live && setDone(tokens ? { code, tokens } : null),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [lang, code]);
  if (!done || !code.startsWith(done.code)) return null;
  return { tokens: done.tokens, rest: code.slice(done.code.length) };
}

/** How long a copy button says that it copied. */
const COPIED_MS = 1600;

/**
 * Copies text with the app's own `write`, which says whether it worked and keeps its identity;
 * `copied` is true for a moment after it did, and a notice says it when it did not, in `failed` or
 * in words for any text.
 */
export function useCopied(write: (text: string) => Promise<boolean>, failed?: string) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = useCallback(
    async (text: string) => {
      if (!(await write(text).catch(() => false))) {
        tell({ tone: "error", text: failed ?? t("common.copyFailed") });
        return false;
      }
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), COPIED_MS);
      return true;
    },
    [write, failed, tell, t],
  );
  return { copied, copy };
}

/** What a reply's preview or view needs from the chat it sits in. */
export interface PreviewChat {
  botId: string;
  botName: string;
  /**
   * Hands a page's prompt to the Bot as a turn with no message of the person shown; null outside
   * the Bot's chat, where the prompts answer undelivered.
   */
  onSend: FrameSend | null;
  /** Where the page a line names is read, by that name. */
  paths: ReadonlyMap<string, string>;
  /** Whether the Bot hears of the faults of the pages it drew here. */
  reports: boolean;
  /** Grows when a turn ends, so a preview reads its file again after the Bot may have changed it. */
  version: number;
}

const PreviewContext = createContext<PreviewChat | null>(null);
export const PreviewProvider = PreviewContext.Provider;

/** The Bot's chat a reply sits in, or a routine's run read elsewhere; null in a report or a card. */
export const usePreviewChat = () => useContext(PreviewContext);

/** The page or file a reply's `::preview` line names, read again after each turn of the chat. */
export function usePreviewPage(chat: PreviewChat, file: string) {
  const { client } = useApi();
  const path = chat.paths.get(file);
  const preview = useQuery({
    // The stored reply gives the same page a newer address, which must not draw it from scratch.
    queryKey: ["chat-page", chat.botId, file, path === undefined ? null : fileRefKey(path)],
    queryFn: async ({ signal }) => {
      if (path === undefined) throw new Error("The reply names no such page.");
      return client.files.preview({ botId: chat.botId, path }, { signal });
    },
    meta: { ownErrorState: true },
    retry: false,
  });
  const { refetch } = preview;
  useEffect(() => {
    if (chat.version > 0) void refetch();
  }, [chat.version, path, refetch]);
  return preview;
}

/**
 * When the reply around a view was written, so it draws with the version of its time; null for the
 * reply being written, which draws with the newest. The device's own clock never picks a version.
 */
const ViewMoment = createContext<number | null>(null);
export const ViewMomentProvider = ViewMoment.Provider;

/**
 * The version a reply's view draws with, as the view stood when the reply was written. It is
 * `unreadable` when the fence could not be read, no such view was registered then or the data
 * misses its schema, and `unread` when the server did not answer.
 */
export function useReplyView(view: ViewUse) {
  const { orpc } = useApi();
  const at = useContext(ViewMoment);
  const readable = view.problem === null;
  const history = useQuery({
    ...orpc.views.history.queryOptions({ input: { name: view.name } }),
    enabled: readable,
    meta: { ownErrorState: true },
  });
  const id = history.data ? viewVersionAt(history.data, at ?? Number.POSITIVE_INFINITY) : null;
  const version = useQuery({
    ...orpc.views.drawn.queryOptions({ input: { id: id ?? "" } }),
    enabled: id !== null,
    meta: { ownErrorState: true },
    staleTime: Number.POSITIVE_INFINITY,
  });
  const problem = useMemo(
    () => (version.data ? viewDataProblem(version.data.schema, view.data) : null),
    [version.data, view.data],
  );
  if (!readable || (history.data && id === null) || problem !== null)
    return { state: "unreadable" as const, label: version.data?.title ?? view.name };
  if (history.isError || version.isError) return { state: "unread" as const };
  if (!version.data) return { state: "opening" as const };
  return { state: "drawn" as const, version: version.data };
}

/**
 * Why a reply failed, in the person's words: the fix that fits the cause Hermes named, or Hermes's
 * own line in `detail` when it named none, and shortening the chat where that is the fix.
 */
export function useReplyFailure({
  botId,
  topic,
  error,
  failure,
}: {
  botId: string;
  topic: string | null;
  error: string | undefined;
  failure: TurnFailure | undefined;
}) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const summarize = useMutation(orpc.bots.summarize.mutationOptions());
  const fix = failureFix(failure);
  const service = failure?.service ?? t("chat.failure.service");
  const resetsAt = failure?.resetsAt;
  const line = error?.split("\n")[0]?.slice(0, 160);
  return {
    fix,
    why:
      fix === "limit" && resetsAt !== undefined && resetsAt > Date.now()
        ? t("chat.failure.why.limitUntil", {
            service,
            when: dateFormat(i18n.language, {
              weekday: "short",
              hour: "numeric",
              minute: "2-digit",
            }).format(new Date(resetsAt)),
          })
        : fix
          ? t(`chat.failure.why.${fix}`, { service })
          : null,
    detail: !fix && line ? t("chat.failedDetail", { message: line }) : null,
    summarizing: summarize.isPending,
    summarized: summarize.data?.summarized === true,
    summarizeFailed: summarize.isError || summarize.data?.summarized === false,
    summarize: () => summarize.mutate(topic ? { botId, topic } : { botId }),
  };
}

/** Rewriting the lookout's explanation and asking the Bot about it, with what went wrong. */
export function useLookoutRewrite({
  explain,
  ask,
}: {
  /** Rewrites the explanation; false when none came. */
  explain: (depth: LookoutDepth) => Promise<boolean>;
  /** Quotes the note in the message box; false when the box holds text. */
  ask: () => boolean;
}) {
  const [writing, setWriting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [boxFull, setBoxFull] = useState(false);
  return {
    writing,
    failed,
    boxFull,
    write: (depth: LookoutDepth) => {
      setWriting(true);
      setFailed(false);
      setBoxFull(false);
      void explain(depth).then((done) => {
        setWriting(false);
        setFailed(!done);
      });
    },
    askBot: () => setBoxFull(!ask()),
  };
}
