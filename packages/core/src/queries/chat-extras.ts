import type { ChatExportFormat } from "@novogent/api/schemas/chat";
import { personId } from "@novogent/api/schemas/person";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { botGoals, botTasks, connectionsTileNote, exportFileName, teamOf } from "../index.ts";
import { useApi } from "./api.ts";
import { useTopicName } from "./topic-actions.ts";
import { useTopics } from "./topics.ts";

/**
 * The pictures of the company's people by the id a chat names them with (`person:<user id>`).
 * The organization chart is read only while `needed`, when the chat shows another person's message.
 */
export function usePeoplePictures(needed: boolean): ReadonlyMap<string, string> {
  const { orpc } = useApi();
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    enabled: needed,
    staleTime: 5 * 60_000,
    retry: false,
    meta: { ownErrorState: true },
  });
  return useMemo(
    () =>
      new Map(
        (chart.data?.members ?? []).flatMap((member) =>
          member.kind === "person" && member.picture
            ? [[personId(member.ref), member.picture] as const]
            : [],
        ),
      ),
    [chart.data],
  );
}

/**
 * The Bot's connections: whether a sign-in it started still waits, and how many are on. Null for
 * whoever does not manage the Bot.
 */
export function useConnectionsSummary(
  botId: string,
  manages: boolean,
): { label: string; waiting: boolean } | null {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const summary = useQuery({
    ...orpc.connections.summary.queryOptions({ input: { botId } }),
    enabled: manages,
    meta: { ownErrorState: true },
  });
  if (!manages || summary.isError || summary.data?.available === false) return null;
  const note = summary.data ? connectionsTileNote(summary.data) : null;
  return {
    label: note
      ? t("chat.composer.connections", {
          state:
            note.key === "connections.tile.on" ? t(note.key, { count: note.count }) : t(note.key),
        })
      : t("connections.tile.label"),
    waiting: note?.key === "connections.tile.connecting",
  };
}

/** Summarizes the chat's earlier messages now; `failed` when Hermes did not. */
export function useSummarize(botId: string, topic: string | null) {
  const { orpc } = useApi();
  const summarize = useMutation(orpc.bots.summarize.mutationOptions());
  return {
    run: () => summarize.mutate(topic ? { botId, topic } : { botId }),
    pending: summarize.isPending,
    failed: summarize.data?.summarized === false || summarize.isError,
  };
}

/**
 * The chat's name for its export: the main chat, or the topic's title, archived ones too. The topic
 * lists are read only while `enabled`.
 */
export function useChatName(botId: string, topic: string | null, enabled: boolean): string {
  const nameOf = useTopicName();
  const shown = useTopics(botId, { enabled: enabled && topic !== null });
  const listed = shown.data?.find((each) => each.id === topic);
  const archived = useTopics(botId, {
    archived: true,
    enabled: enabled && topic !== null && shown.isSuccess && !listed,
  });
  if (topic === null) return nameOf(null);
  return nameOf(listed ?? archived.data?.find((each) => each.id === topic) ?? { title: null });
}

const EXPORT_TYPES: Record<ChatExportFormat, string> = {
  md: "text/markdown;charset=utf-8",
  html: "text/html;charset=utf-8",
  json: "application/json;charset=utf-8",
};

/**
 * Exports a chat as Hermes renders it and hands the file to `onFile`, named after the Bot and the
 * chat. A refused export says why.
 */
export function useChatExport({
  botId,
  topic,
  name,
  chat,
  onFile,
}: {
  botId: string;
  topic: string | null;
  /** The Bot's name. */
  name: string;
  /** The chat's name. */
  chat: string;
  onFile: (file: { name: string; type: string; content: string }) => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  return useMutation({
    mutationFn: async ({ format, redact }: { format: ChatExportFormat; redact: boolean }) => {
      const { content } = await client.bots.export({
        botId,
        format,
        redact,
        ...(topic ? { topic } : {}),
      });
      await onFile({
        name: exportFileName(t("chat.export.file", { name, chat }), format),
        type: EXPORT_TYPES[format],
        content,
      });
    },
    onError: (error) =>
      tell({
        tone: "error",
        text:
          error instanceof ORPCError && error.code === "TOO_LARGE"
            ? t("chat.export.tooLarge")
            : error instanceof ORPCError && error.code === "EMPTY"
              ? t("chat.export.empty")
              : t("chat.export.failed"),
      }),
  });
}

/**
 * What the chat's Bot stands in: its team in the organization chart, its tasks not done and the
 * goals it works toward. `unavailable`: its computer is out of reach, so its tasks are unknown.
 */
export function useBotStanding(
  botId: string,
  bot: { machine?: { id: string } | null } | undefined,
) {
  const { orpc } = useApi();
  const board = useQuery({ ...orpc.board.list.queryOptions(), meta: { ownErrorState: true } });
  const state = useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const unavailable = bot
    ? (board.data?.offline.some((id) => !bot.machine || bot.machine.id === id) ?? false)
    : false;
  const tasks = useMemo(() => (board.data ? botTasks(board.data, botId) : []), [board.data, botId]);
  const goals = useMemo(
    () => (state.data ? botGoals(state.data.goals, botId) : []),
    [state.data, botId],
  );
  const team = useMemo(() => teamOf(chart.data?.members ?? [], botId), [chart.data, botId]);
  return { tasks, goals, team, unavailable };
}
