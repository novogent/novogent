import type { Database } from "@novogent/db";
import { userAppearance } from "@novogent/db/schema/appearance";
import { openOwner } from "@novogent/auth/people";
import { user } from "@novogent/db/schema/auth";
import { languages, loadFixedT, type Language } from "@novogent/i18n/catalog";
import { eq } from "drizzle-orm";

import { cardDesk } from "../company/cards";
import { personZone, serverZone } from "../company/clock";
import type { CompanySource } from "../company/installations";
import { directoryParts } from "../company/installations";
import { companyMain } from "../schemas/bot-id";

// The main Bot's messages about Novogent's own updates. The server writes them as the Bot's cards,
// which reach the person's phone and stay until read: no model runs, so nothing is spent, a Bot
// that cannot answer still tells it, and no text a Bot read can change what it says.

/** What a message is about, with the values its words need; times are epoch milliseconds. */
export type UpdateNews =
  | { kind: "will"; version: string; from: number; latest: number; notes: Notes }
  | { kind: "new"; version: string; notes: Notes }
  | { kind: "needs"; version: string; why: Need; minHermes: string; security: boolean }
  | { kind: "done"; version: string; from: string }
  | { kind: "failed"; version: string; from: string; again: boolean }
  | { kind: "quiet" };
type Notes = { en: string; tr: string };
type Need = "hermes" | "shared" | "off" | "container" | "noService";

const languageOf = (value: string | null | undefined): Language | null =>
  languages.find((language) => language === value) ?? null;

/** Every owner of the company, with the language and the zone they read in. */
async function owners(db: Database, fallback: Language) {
  const rows = await db
    .select({ id: user.id, language: userAppearance.language })
    .from(user)
    .leftJoin(userAppearance, eq(userAppearance.userId, user.id))
    .where(openOwner);
  return Promise.all(
    rows.map(async ({ id, language }) => ({
      id,
      language: languageOf(language) ?? fallback,
      zone: (await personZone(db, id)) ?? serverZone(),
    })),
  );
}

async function wordsOf(news: UpdateNews, language: Language, zone: string) {
  const { t } = await loadFixedT(language);
  const time = (at: number) =>
    new Intl.DateTimeFormat(language, {
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: zone,
      timeZoneName: "short",
    }).format(at);
  const notes = (each: Notes) => (language === "tr" ? each.tr : each.en);
  switch (news.kind) {
    case "will":
      return {
        title: t("settings.updates.tell.willTitle", { version: news.version }),
        body: t("settings.updates.tell.willBody", {
          from: time(news.from),
          latest: time(news.latest),
          notes: notes(news.notes),
        }),
      };
    case "new":
      return {
        title: t("settings.updates.tell.newTitle", { version: news.version }),
        body: t("settings.updates.tell.newBody", { notes: notes(news.notes) }),
      };
    case "needs":
      return {
        title: t(`settings.updates.tell.${news.security ? "needsTitle" : "newTitle"}`, {
          version: news.version,
        }),
        body: t(`settings.updates.tell.needs.${news.why}`, { hermes: news.minHermes }),
      };
    case "done":
      return {
        title: t("settings.updates.tell.doneTitle", { version: news.version }),
        body: t("settings.updates.tell.doneBody", { from: news.from }),
      };
    case "failed":
      return {
        title: t("settings.updates.tell.failedTitle", { version: news.version }),
        body: t(`settings.updates.tell.${news.again ? "failedAgain" : "failedBody"}`, {
          from: news.from,
        }),
      };
    case "quiet":
      return {
        title: t("settings.updates.tell.quietTitle"),
        body: t("settings.updates.tell.quietBody"),
      };
  }
}

/**
 * Tells every owner in their own language and answers the cards, or null while the company has no
 * main Bot to tell it or no owner yet; the caller tries again. An open card with the same title is
 * kept, so telling twice after a crash shows it once.
 */
export async function tellOwners(
  source: CompanySource,
  news: UpdateNews,
  fallback: Language,
): Promise<string[] | null> {
  const parts = await directoryParts(source);
  const main = companyMain(parts.find((part) => part.primary)?.bots ?? []);
  const people = await owners(source.db, fallback);
  if (!main || people.length === 0) return null;
  const cards: string[] = [];
  for (const { id, language, zone } of people) {
    const { title, body } = await wordsOf(news, language, zone);
    const card = await cardDesk(source).raise(
      main.id,
      { kind: "follow_up", title, body, sources: [], replies: [] },
      id,
    );
    if (typeof card.id === "string") cards.push(card.id);
  }
  return cards;
}
