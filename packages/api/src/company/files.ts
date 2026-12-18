import { company, type HermesHub } from "@novogent/hermes";

/** The prompt files every Bot's sessions read; `server.json` is the channel's own. */
export type PromptFile = Exclude<company.CompanyFile, "server.json">;

const holders = new WeakMap<HermesHub, () => boolean>();

/**
 * Ties the prompt files on a Hermes root to the channel this server opened there. Two servers can
 * share one root (a test stack beside a development server), and only the one holding the channel
 * writes what every Bot reads; it writes its own files again each time it takes the channel.
 */
export function tiePromptFiles(hub: HermesHub, holding: () => boolean): void {
  holders.set(hub, holding);
}

/** Writes a prompt file every Bot reads, unless another server holds this Hermes root's channel. */
export async function writePromptFile(
  hub: HermesHub,
  name: PromptFile,
  content: string,
): Promise<void> {
  if (holders.get(hub)?.() === false) return;
  await company.writeCompanyFile(hub, name, content);
}
