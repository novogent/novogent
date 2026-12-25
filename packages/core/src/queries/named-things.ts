import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { matchingThings, type AtThing } from "../chat/named-things.ts";
import { useApi } from "./api.ts";
import { cardTarget } from "./board.ts";
import { useTopics } from "./topics.ts";

const STALE_MS = 60_000;

/**
 * What "@" offers in a Bot's chat besides the Bots, for what was typed after it (null while the list
 * is closed, which asks nothing): the person's topics with this Bot, its tasks and its files. The
 * server answers each with only what this person may open.
 */
export function useNamedThings(
  botId: string,
  topic: string | null,
  query: string | null,
): { topics: AtThing[]; cards: AtThing[]; files: AtThing[] } {
  const { orpc } = useApi();
  const enabled = query !== null;
  const reading = { enabled, staleTime: STALE_MS, meta: { ownErrorState: true } };
  const topics = useTopics(botId, { enabled }).data;
  const board = useQuery({ ...orpc.board.list.queryOptions(), ...reading }).data;
  const handed = useQuery({ ...orpc.files.handedOver.queryOptions(), ...reading }).data;
  return useMemo(() => {
    if (query === null) return { topics: [], cards: [], files: [] };
    const seen = new Set<string>();
    return {
      topics: matchingThings(
        query,
        (topics ?? []).flatMap((each) =>
          each.id === topic
            ? []
            : [
                {
                  kind: "topic" as const,
                  id: each.id,
                  botId,
                  label: each.title ?? each.preview ?? "",
                  at: each.at ?? each.startedAt,
                },
              ],
        ),
      ),
      cards: matchingThings(
        query,
        (board?.columns ?? [])
          .flatMap((column) => column.cards)
          .filter((card) => cardTarget(card) === botId)
          .map((card) => ({
            kind: "card" as const,
            id: card.id,
            botId,
            label: card.title,
            at: card.completedAt ?? card.startedAt ?? card.createdAt,
          })),
      ),
      files: matchingThings(
        query,
        // The newest hand-over of a file stands first; the Bot finds one only by its place.
        (handed?.files ?? []).flatMap((file) => {
          if (file.botId !== botId || !file.folderPath || seen.has(file.folderPath)) return [];
          seen.add(file.folderPath);
          return [
            { kind: "file" as const, id: file.folderPath, botId, label: file.name, at: file.at },
          ];
        }),
      ),
    };
  }, [botId, topic, query, topics, board, handed]);
}
