import { BOT_CHAT, readConversationsWith } from "@novogent/auth/conversations";

import type { CompanySource } from "../company/installations";
import type { SharedRoster } from "../schemas/roster";
import { companyRoster } from "./company-roster";

/**
 * The topic of `userId` a Bot's turn runs in, read from what the Bot does right now: a turn that
 * calls the server is running. Undefined for their main conversation, and whenever more than one of
 * their conversations runs, because only the main one is then safe to name.
 */
export async function runningTopic(
  source: CompanySource,
  userId: string,
  botId: string,
): Promise<string | undefined> {
  const own = await readConversationsWith(source.db, userId, botId);
  let roster: SharedRoster | undefined;
  companyRoster(source).subscribe((now) => {
    roster ??= now;
  })();
  return topicAtWork(
    roster?.bots.find((row) => row.bot.id === botId),
    own,
  );
}

export function topicAtWork(
  row: SharedRoster["bots"][number] | undefined,
  own: Awaited<ReturnType<typeof readConversationsWith>>,
): string | undefined {
  if (!row) return undefined;
  const main =
    own.main === BOT_CHAT ? row.live : row.people.find((each) => each.session === own.main)?.live;
  if (main?.running) return undefined;
  const topics = row.elsewhere.flatMap((work) =>
    work.kind === "chat" &&
    work.session !== undefined &&
    (own.topics.has(work.session) || own.shared.has(work.session))
      ? [work.session]
      : [],
  );
  return topics.length === 1 ? topics[0] : undefined;
}
