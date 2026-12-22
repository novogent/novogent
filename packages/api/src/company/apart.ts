import { workedWithBySeveral } from "@novogent/auth/bot-access";

import { runMemoryAction } from "./ability-dispatch";
import { BindingError } from "./bindings";
import type { CompanySource } from "./installations";

// Hermes keeps one memory and one session search per Bot, without the person each part came from.
// A Bot that several people work with therefore takes a turn only while its Hermes has both off.

/** How long a confirmation stands before Hermes is asked again; its settings can change there. */
const CONFIRMED_MS = 60_000;

interface Kept {
  confirmed: Map<string, number>;
  running: Map<string, Promise<void>>;
}
const states = new WeakMap<CompanySource["db"], Kept>();

/** Hermes could not be brought to keep the Bot's people apart, so the turn must not start. */
export class NotKeptApart extends Error {
  override name = "NotKeptApart";
}

/**
 * Makes sure the Bot carries nothing from one person's conversations to another's, turning its
 * Hermes memory off the first time a second person works with it. Does nothing for a Bot one person
 * uses. Throws {@link NotKeptApart} when Hermes does not confirm.
 */
export async function requireApart(source: CompanySource, botId: string): Promise<void> {
  if (!(await workedWithBySeveral(source.db, botId))) return;
  const state = states.get(source.db) ?? { confirmed: new Map(), running: new Map() };
  states.set(source.db, state);
  if ((state.confirmed.get(botId) ?? 0) > Date.now()) return;
  const run =
    state.running.get(botId) ??
    runMemoryAction(source, botId, { op: "keepApart" })
      .then((reply) => {
        if (reply.op !== "keepApart") throw new BindingError("mismatch");
        state.confirmed.set(botId, Date.now() + CONFIRMED_MS);
      })
      .finally(() => state.running.delete(botId));
  state.running.set(botId, run);
  try {
    await run;
  } catch (cause) {
    throw new NotKeptApart("The Bot's memory could not be kept apart.", { cause });
  }
}
