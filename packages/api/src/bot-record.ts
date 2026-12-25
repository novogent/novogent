import { BOT_MODE_KEY, NOVOGENT_KEY } from "./company/presentation";
import type { BoundProfile } from "./company/bindings";
import { discoverBots } from "./company/identity";
import type { HermesHub, HermesProfile } from "@novogent/hermes";

import { defaultAvatar } from "@novogent/avatar";
import { hexHue, oklchHex } from "@novogent/tokens";

import { botImagePath } from "./bot-image";
import {
  BOT_NAME_MAX,
  botAvatarSchema,
  isNamedAfter,
  plainName,
  type Bot,
  type BotAvatar,
} from "./schemas/bots";
import { wholeStarters, type Starter } from "./schemas/starters";

// What Novogent adds to a Hermes profile lives where Hermes Bot Mode keeps it, so every app that
// reads Bot Mode sees the same Bot: the name and colour in ui_meta['hermes-bots'] ({title, color}),
// and the exact hue, the template it came from and its look in ui_meta['novogent']
// ({hue, template, avatar}), beside the ways to start a chat it was given ({starters}; a Bot without
// the key shows its template's). What a Bot is for is the
// profile's description, which Hermes also uses to route board tasks. A Bot made by chat carries
// `setup: "chat"` there until its next edit; its own `set_up_bot` call is such an edit. That edit leaves
// `provisional: true` until the profile, made as "new-bot", is renamed after the Bot. The picture a Bot
// wears is the profile's own avatar asset; ui_meta['novogent'].image stamps when Novogent last set it,
// so the address clients load it from changes with it.

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Only for the primary installation. Each other Hermes also has its own default profile. */
export function primaryProfile(listed: readonly BoundProfile[]): BoundProfile | undefined {
  const marked = listed.filter((bot) => bot.main);
  return marked.length === 1 && marked[0]?.profile.name === "default" ? marked[0] : undefined;
}

/** A Hermes profile as the Bot every client shows. */
export function toBot({
  botId,
  profile,
  main,
}: Pick<BoundProfile, "botId" | "profile" | "main">): Bot {
  const meta = record(profile.ui_meta);
  const look = record(meta?.[BOT_MODE_KEY]);
  const own = record(meta?.[NOVOGENT_KEY]);
  const given = text(look?.title) || profile.display_name || profile.name;
  // Another computer names its own Bots, and Bots read these names inside texts of the server.
  const name =
    given
      .replace(/[\s\p{Cc}]+/gu, " ")
      .trim()
      .slice(0, BOT_NAME_MAX)
      .trimEnd() || profile.name;
  const description = (profile.description ?? "").trim();
  const hue =
    typeof own?.hue === "number" && Number.isInteger(own.hue) && own.hue >= 0 && own.hue < 360
      ? own.hue
      : hexHue(text(look?.color));
  const template = text(own?.template);
  return {
    id: botId,
    profileName: profile.name,
    name,
    // Bot Mode writes "Name — what it is for"; the Bot's purpose is what follows the name.
    description: description.startsWith(`${given} — `)
      ? description.slice(given.length + 3)
      : description,
    hue,
    template: /^[a-z][a-z0-9-]{0,31}$/.test(template) ? template : null,
    section: text(look?.sectionName) || null,
    model: profile.model || null,
    isDefault: main,
    avatar: avatarOf(own?.avatar, botId),
    image: profile.has_avatar
      ? botImagePath(botId, typeof own?.image === "number" ? own.image : 0)
      : null,
    ...(own?.setup === "chat" ? { settingUp: true } : {}),
  };
}

/**
 * The Bots as every client shows them, read from Hermes now in one list, whose every row carries
 * Bot Mode's name and colour. `ids` keeps only those Bots.
 */
export async function freshBots(hub: HermesHub, ids?: readonly string[]): Promise<Bot[]> {
  const listed = await discoverBots(hub);
  return (ids ? listed.filter((row) => ids.includes(row.botId)) : listed).map(toBot);
}

/** The names people read for these Bots, from Hermes now; a Bot Hermes does not list is left out. */
export async function botNames(
  hub: HermesHub,
  ids: readonly string[],
): Promise<Map<string, string>> {
  return new Map((await freshBots(hub, ids)).map((bot) => [bot.id, bot.name]));
}

/** The name the Bot's profile still has to take: it chose one in chat after the profile was made. */
export function nameToTake(profile: Pick<HermesProfile, "name" | "ui_meta">): string | null {
  const meta = record(profile.ui_meta);
  if (record(meta?.[NOVOGENT_KEY])?.provisional !== true) return null;
  const name = text(record(meta?.[BOT_MODE_KEY])?.title);
  return plainName(name, 1) && !isNamedAfter(profile.name, name) ? name : null;
}

/** The record without the mark `nameToTake` reads, once the profile has its name. */
export function namedRecords(profile: HermesProfile | null) {
  const { provisional: _done, ...own } = record(record(profile?.ui_meta)?.[NOVOGENT_KEY]) ?? {};
  return { [NOVOGENT_KEY]: own };
}

/** The starters the Bot was given; null when it was given none, so its template's show. */
export function botStarters(profile: Pick<HermesProfile, "ui_meta"> | null): Starter[] | null {
  const held = record(record(profile?.ui_meta)?.[NOVOGENT_KEY])?.starters;
  return Array.isArray(held) ? wholeStarters(held) : null;
}

/** The record with other starters; null goes back to those of its template. */
export function starterRecords(profile: HermesProfile | null, starters: Starter[] | null) {
  const { starters: _held, ...own } = record(record(profile?.ui_meta)?.[NOVOGENT_KEY]) ?? {};
  return { [NOVOGENT_KEY]: { ...own, ...(starters ? { starters } : {}) } };
}

/** The look the Bot wears, or the one its id picks when nobody chose one. */
function avatarOf(stored: unknown, id: string): BotAvatar {
  const own = botAvatarSchema.safeParse(stored);
  return own.success ? own.data : defaultAvatar(id);
}

/**
 * The records of a Bot made by chat: its first name, colour and look, and the mark that it names
 * itself.
 */
export function setupRecords(
  profile: HermesProfile | null,
  look: { name: string; hue: number; avatar?: BotAvatar },
): Record<string, Record<string, unknown>> {
  const records = lookRecords(profile, { ...look, template: null });
  return { ...records, [NOVOGENT_KEY]: { ...records[NOVOGENT_KEY], setup: "chat" } };
}

/**
 * The ui_meta records that carry a Bot's name, colour and, when one is given, its look, merged over
 * what the profile holds. Bot Mode's colour is the look's own colour when it has one. `image` is
 * when its picture was set, or null once it is taken off; left out, the stamp stays as it is. So do
 * its `starters`, where null goes back to those of its template.
 */
export function lookRecords(
  profile: HermesProfile | null,
  look: {
    name: string;
    hue: number;
    template: string | null;
    avatar?: BotAvatar;
    image?: number | null;
    starters?: Starter[] | null;
  },
): Record<string, Record<string, unknown>> {
  const meta = record(profile?.ui_meta);
  const botMode = record(meta?.[BOT_MODE_KEY]) ?? {};
  const own = record(meta?.[NOVOGENT_KEY]) ?? {};
  // An edit names the Bot here, so a name it gave itself in chat no longer wins.
  const { template: _template, setup, image: stamp, starters: held, ...ownRest } = own;
  const starters = look.starters === undefined ? held : look.starters;
  const image = look.image === undefined ? stamp : look.image;
  const avatar = look.avatar ?? botAvatarSchema.safeParse(own.avatar).data;
  return {
    [BOT_MODE_KEY]: {
      ...(botMode.created === undefined ? { created: Date.now() } : {}),
      ...botMode,
      title: look.name,
      color: avatar?.color ?? hueHex(look.hue),
    },
    [NOVOGENT_KEY]: {
      ...ownRest,
      ...(setup === "chat" ? { provisional: true } : {}),
      hue: look.hue,
      ...(look.template ? { template: look.template } : {}),
      ...(look.avatar ? { avatar: look.avatar } : {}),
      ...(typeof image === "number" ? { image } : {}),
      ...(starters ? { starters } : {}),
    },
  };
}

// The colour Bot Mode stores is a CSS hex; Novogent draws in OKLCH. Without a colour of its own the
// hex is the avatar's middle tone, oklch(0.66 0.17 hue), and a hex written by another app reads back as its hue.

/** A Bot hue as the sRGB hex Bot Mode keeps in `color`. */
export function hueHex(hue: number): string {
  return oklchHex(0.66, 0.17, hue);
}
