import { resolve } from "node:path";

import { company, type HermesHub } from "@novogent/hermes";

import { COMPANY_BOT_ID, PROFILE_NAME_PATTERN } from "../schemas/bot-id";
import type { BoundProfile } from "./bindings";

/** The prompt files every Bot's sessions read; `server.json` is the channel's own. */
export type PromptFile = Exclude<company.CompanyFile, "server.json">;

/** Only this home's current bindings identify the Bot behind a local Hermes profile. */
export function workspaceFile(
  root: string | undefined,
  bindings: readonly Pick<BoundProfile, "profile" | "botId" | "main">[],
): string {
  const botIds = Object.fromEntries(
    bindings
      .filter(
        ({ profile, botId }) =>
          PROFILE_NAME_PATTERN.test(profile.name) && COMPANY_BOT_ID.test(botId),
      )
      .map(({ profile, botId }) => [profile.name, botId]),
  );
  const shared = bindings.some((bot) => bot.main);
  return `${JSON.stringify({ root: root ? resolve(root) : null, shared, botIds })}\n`;
}

const holders = new WeakMap<HermesHub, () => boolean>();

/**
 * Ties the prompt files on a Hermes root to the channel this server opened there. Two servers can
 * share one root (a test stack beside a development server), and only the one holding the channel
 * writes what every Bot reads; it writes its own files again each time it takes the channel.
 */
export function tiePromptFiles(hub: HermesHub, holding: () => boolean): void {
  holders.set(hub, holding);
}

export function holdsPromptFiles(hub: HermesHub) {
  return holders.get(hub)?.() !== false;
}

/** Writes a prompt file every Bot reads, unless another server holds this Hermes root's channel. */
export async function writePromptFile(
  hub: HermesHub,
  name: PromptFile,
  content: string,
): Promise<void> {
  if (!holdsPromptFiles(hub)) return;
  await company.writeCompanyFile(hub, name, content);
}
