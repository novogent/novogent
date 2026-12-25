import type { BotCard } from "@novogent/api/schemas/cards";
import type { DraftSource } from "@novogent/api/schemas/draft-basis";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";

import { asQuote } from "../index.ts";
import type { MarkMessage } from "../react/use-bot-chat.ts";
import { useApi } from "./api.ts";
import { useRefreshTopics } from "./topics.ts";

/** A source's title inside a Markdown link, with what would end it taken literally. */
const linkText = (title: string) => title.replace(/[\\[\]]/g, "\\$&");

/** The card's sources as a Markdown list. */
export const sourceList = (sources: BotCard["sources"]): string =>
  sources.map(({ title, link }) => `- [${linkText(title)}](<${link}>)`).join("\n");

/** Sources as one Markdown line; one without an address is only named. */
export const sourceLine = (sources: readonly DraftSource[]): string =>
  sources
    .map(({ title, link }) =>
      link ? `[${linkText(title)}](<${link}>)` : title.replace(/[\\[\]*_`~<>#|]/g, "\\$&"),
    )
    .join(", ");

/**
 * What a reply says to the Bot: the reply first, which names the new topic in the lists, then the
 * card, since the topic knows nothing of it. The card is quoted, because it may repeat a mail or a
 * page, whose words are not the person's own.
 */
export function cardReplyMessage(
  card: Pick<BotCard, "title" | "body" | "why" | "sources">,
  reply: string,
  about: string,
): string {
  const said = [`**${card.title}**`, card.body, card.why, sourceList(card.sources)];
  return [reply, about, asQuote(said.filter(Boolean).join("\n\n"))].join("\n\n");
}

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
