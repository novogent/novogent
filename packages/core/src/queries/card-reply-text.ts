import type { BotCard } from "@novogent/api/schemas/cards";
import type { DraftSource } from "@novogent/api/schemas/draft-basis";

import { asQuote } from "../chat/file-marks.ts";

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
