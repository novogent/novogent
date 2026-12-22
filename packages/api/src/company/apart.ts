import { createHash } from "node:crypto";

import { workedWithBySeveral } from "@novogent/auth/bot-access";
import { readSetReach } from "@novogent/auth/bot-reach";
import { BOT_CHAT, holderOf } from "@novogent/auth/conversations";

import { runMemoryAction } from "./ability-dispatch";
import { activeBinding, BindingError } from "./bindings";
import type { CompanySource } from "./installations";
import type { MemoryAction } from "./memory-actions";

// Hermes keeps one memory and one session search per Bot, without the person each part came from.
// A Bot that several people work with therefore takes a turn only while its Hermes has both off.

/** How long a confirmation stands before Hermes is asked again; its settings can change there. */
const CONFIRMED_MS = 60_000;

interface Kept {
  /** By the Bot's place on a computer and what was confirmed there. */
  confirmed: Map<string, number>;
  running: Map<string, Promise<void>>;
}
const states = new WeakMap<CompanySource["db"], Kept>();

/** The folder a Bot keeps its notes for a person in: a name that tells nobody whose it is. */
export const notesFolder = (userId: string): string =>
  createHash("sha256").update(`notes:${userId}`).digest("hex").slice(0, 32);

/** Hermes could not be brought to keep the Bot's people apart, so the turn must not start. */
export class NotKeptApart extends Error {
  override name = "NotKeptApart";
}

type Setting = Extract<MemoryAction, { op: "keepApart" | "setReach" }>;

/** Has the Bot's Hermes take a setting, unless it confirmed the same one a moment ago. */
async function confirm(
  source: CompanySource,
  botId: string,
  binding: string,
  setting: Setting,
): Promise<void> {
  const state = states.get(source.db) ?? { confirmed: new Map(), running: new Map() };
  states.set(source.db, state);
  const key = JSON.stringify([binding, setting]);
  if ((state.confirmed.get(key) ?? 0) > Date.now()) return;
  const run =
    state.running.get(key) ??
    runMemoryAction(source, botId, setting)
      .then((reply) => {
        if (reply.op !== setting.op) throw new BindingError("mismatch");
        // Hermes holds one of these at a time, so the one before no longer counts.
        for (const held of state.confirmed.keys())
          if (held.startsWith(JSON.stringify([binding, { op: setting.op }]).slice(0, -2)))
            state.confirmed.delete(held);
        state.confirmed.set(key, Date.now() + CONFIRMED_MS);
      })
      .finally(() => state.running.delete(key));
  state.running.set(key, run);
  await run;
}

/**
 * Makes sure the Bot's Hermes holds what the company decided before a turn starts: nothing goes from
 * one person's conversations to another's once a second person works with the Bot, and what an owner
 * turned off in conversations is off. Asks nothing for a Bot one person uses with everything on.
 * Throws {@link NotKeptApart} when Hermes does not confirm.
 */
export async function requireApart(source: CompanySource, botId: string): Promise<void> {
  const [several, reach] = await Promise.all([
    workedWithBySeveral(source.db, botId),
    readSetReach(source.db, botId),
  ]);
  if (!several && !reach) return;
  try {
    const { bindingId } = await activeBinding(source.db, botId);
    if (several) {
      // Only somebody who was alone with the Bot holds its Bot Chat, so its notes come from them.
      const holder = await holderOf(source.db, botId, BOT_CHAT);
      const notes = holder && notesFolder(holder);
      await confirm(source, botId, bindingId, { op: "keepApart", notes });
    }
    if (reach) await confirm(source, botId, bindingId, { op: "setReach", reach });
  } catch (cause) {
    throw new NotKeptApart("The Bot's settings for conversations were not confirmed.", { cause });
  }
}
