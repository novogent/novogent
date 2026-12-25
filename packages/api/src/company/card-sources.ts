import { seesDecision, viewerOf, worksWith } from "../access/filters";
import type { Access } from "../access/access";
import type { BotCard } from "../schemas/cards";
import type { CompanySource } from "./installations";
import { readDecision } from "./decisions";
import { reportDesk } from "./reports";

/** Whether this reader may open an in-app source; an address on the web is anybody's to try. */
async function opens(
  { db, access }: Pick<CompanySource, "db"> & { access: Access },
  link: string,
): Promise<boolean> {
  const [, area = "", kind = "", id = ""] =
    /^\/(bots|company)\/([^/]+)(?:\/([^/]+))?$/.exec(link) ?? [];
  if (area === "bots") return worksWith(access, kind);
  if (kind === "reports") {
    const report = await reportDesk(db).read(id);
    return report !== null && worksWith(access, report.botId);
  }
  if (kind === "decisions") {
    const decision = await readDecision(db, id);
    return decision !== null && seesDecision(access, decision, await viewerOf(db, access));
  }
  return true;
}

/**
 * A raised card as this reader gets it: without the sources they may not open, and without the
 * offered answers when they may not message the Bot, since an answer is a message to it.
 */
export async function cardFor(
  context: Pick<CompanySource, "db"> & { access: Access },
  card: BotCard,
): Promise<BotCard> {
  const open = await Promise.all(card.sources.map(({ link }) => opens(context, link)));
  return {
    ...card,
    sources: card.sources.filter((_, index) => open[index]),
    replies: context.access.may(card.botId, "message") ? card.replies : [],
  };
}
