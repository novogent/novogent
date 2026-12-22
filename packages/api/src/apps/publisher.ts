import type { BotRights } from "@novogent/auth/bot-access";
import { readReach } from "@novogent/auth/bot-reach";
import type { appVersion } from "@novogent/db/schema/apps";
import { botBinding, hermesInstallation } from "@novogent/db/schema/installations";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";

import { Access, accessFor } from "../access/access";
import type { Context } from "../context";

// Whose rights an app's page has (ADR-028). Its publisher wrote the page and its viewer only looks at
// it, so it does what both of them may do now and nothing more.

type Published = Pick<
  typeof appVersion.$inferSelect,
  "publisherId" | "publisherUnattended" | "sourceInstallationId" | "bot"
>;
type Source = Pick<Context, "db">;

const both = (a: BotRights, b: BotRights): BotRights => ({
  message: a.message && b.message,
  share: a.share && b.share,
  assign: a.assign && b.assign,
  manage: a.manage && b.manage,
});

/** The Bots of the computer a page came from; null for the company's own, which reaches every Bot. */
async function botsBeside({ db }: Source, installationId: string): Promise<Set<string> | null> {
  const [home] = await db
    .select({ primary: hermesInstallation.primary })
    .from(hermesInstallation)
    .where(eq(hermesInstallation.id, installationId));
  if (home?.primary) return null;
  const bots = await db
    .select({ botId: botBinding.botId })
    .from(botBinding)
    .where(and(eq(botBinding.installationId, installationId), isNull(botBinding.retiredAt)));
  return new Set(bots.map((bot) => bot.botId));
}

/**
 * What the version's publisher may do now, as far as the call that published it reached: the page
 * of another computer has that computer's Bots, and one a routine or a card published has the
 * rights given by name. Neither is an owner's, whoever stood behind it. Null once nobody with an
 * account does.
 */
export async function publisherOf(source: Source, version: Published): Promise<Access | null> {
  const { publisherId, publisherUnattended, sourceInstallationId } = version;
  const access = publisherId === null ? null : await accessFor(source, publisherId);
  if (!access?.person) return null;
  const beside = await botsBeside(source, sourceInstallationId);
  const held = beside ? access.within(beside) : access;
  return publisherUnattended ? held.byName() : held;
}

/** The same, refused for a version nobody with an account stands behind. */
export async function requirePublisher(source: Source, version: Published): Promise<Access> {
  const publisher = await publisherOf(source, version);
  if (publisher) return publisher;
  throw new ORPCError("FORBIDDEN", {
    message: "Whoever published this version has no account any more. Publish the app again.",
  });
}

/**
 * The viewer's rights as far as the publisher holds them too. It names no person, so nothing kept
 * for one is read with it. An owner could give themselves any right, so theirs hold nothing back.
 */
export function pageAccess(viewer: Access, publisher: Access): Access {
  if (publisher.owner) return viewer;
  const shared = [...viewer.bots("see")].map(
    (botId) => [botId, both(viewer.on(botId), publisher.on(botId))] as const,
  );
  return new Access(null, null, new Map(shared));
}

/**
 * Refuses a publish to a caller who may not read the working folder it packs, before anything is
 * read: an owner themselves, or a Bot that reaches the folder. A routine and a card always do
 * (`hermes-plugin/reach.py`), because someone who may give the Bot work set what they do.
 */
export async function requireWorkingFolder(
  context: Pick<Context, "db" | "bot"> & { access: Access },
): Promise<void> {
  const { access, bot, db } = context;
  if (!bot) {
    if (access.owner) return;
    throw new ORPCError("FORBIDDEN", {
      message: "Only an owner publishes from the working folder themselves. Ask a Bot to publish.",
    });
  }
  if (bot.work && !bot.work.shared && !bot.work.outside) return;
  if ((await readReach(db, bot.profile)).files) return;
  throw new ORPCError("FORBIDDEN", {
    message:
      "An owner turned off the working folder for you in conversations, and an app is published from it. " +
      "Someone who may give you work can set the publish as a routine or a card.",
  });
}

/** Refuses a page its Bot unless its publisher may talk with that Bot themselves. */
export async function requirePublisherOnBot(source: Source, version: Published): Promise<void> {
  const publisher = await requirePublisher(source, version);
  if (!publisher.owner && !publisher.may(version.bot, "message"))
    throw new ORPCError("FORBIDDEN", {
      message: "Whoever published this version may not talk with the app's Bot.",
    });
}
