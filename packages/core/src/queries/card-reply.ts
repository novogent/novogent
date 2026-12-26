import type { BotCard } from "@novogent/api/schemas/cards";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";

import type { MarkMessage } from "../react/use-bot-chat.ts";
import { useApi } from "./api.ts";
import { cardReplyMessage } from "./card-reply-text.ts";
import { useRefreshTopics } from "./topics.ts";

/**
 * Answers a card a Bot raised: a new topic with that Bot starts with the card and the reply, the
 * card closes with Undo, and `open` gets the topic. A reply that did not go goes to `back`, and the
 * next try uses the topic already made. `mark` names the device, as in the chat.
 */
export function useCardReply(
  card: BotCard,
  {
    mark,
    open,
    back,
  }: { mark: MarkMessage; open: (topic: string) => void; back: (reply: string) => void },
) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const refreshTopics = useRefreshTopics();
  const topic = useRef<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.cards.list.key() });
  const failed = () => tell({ tone: "error", text: t("company.cards.failed") });
  const { botId, id } = card;
  const send = useMutation({
    mutationFn: async (reply: string) => {
      topic.current ??= (await client.topics.create({ botId })).id;
      const place = { botId, topic: topic.current };
      await client.bots.send({
        ...place,
        text: cardReplyMessage(card, reply, t("company.cards.reply.about")),
        ...(await mark(place)),
      });
      return place.topic;
    },
    onSuccess: async (made) => {
      void refreshTopics(botId);
      open(made);
      try {
        await client.cards.done({ id });
      } catch {
        failed();
        return;
      }
      void refresh();
      tell({
        text: t("company.cards.doneToast"),
        action: {
          label: t("company.cards.undo"),
          onPress: () => void client.cards.restore({ id }).then(refresh).catch(failed),
        },
      });
    },
    onError: (_error, reply) => {
      back(reply);
      tell({ tone: "error", text: t("company.cards.reply.failed") });
    },
  });
  return { busy: send.isPending, send: (reply: string) => send.mutate(reply) };
}
