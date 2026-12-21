import { activeBinding } from "@novogent/api/company/bindings";
import { bindPrimary, bindingOf, verifyTargets } from "@novogent/api/company/identity";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { createSignIn } from "@novogent/auth";
import { createDb } from "@novogent/db";
import { HermesHub } from "@novogent/hermes";

import { ENV } from "./env.server";

export const db = createDb(ENV);
export const signIn = createSignIn(ENV, db);

let hub: Promise<HermesHub> | null = null;
let closed = false;

/**
 * The company's Hermes, resolved on first use; a failed resolve is retried on the next call. Once
 * the server is stopping it refuses, so a request still running does not attach Hermes again.
 */
function primary(): Promise<HermesHub> {
  if (closed) return Promise.reject(new Error("The server is stopping"));
  hub ??= HermesHub.fromEnv(ENV, {
    client: { name: "novogent", version: NOVOGENT_VERSION },
    cwd: ENV.NOVOGENT_WORKSPACE || undefined,
    log: (line) => console.log(line),
  })
    .then(async (open) => {
      try {
        await bindPrimary(db, open);
        return open;
      } catch (error) {
        await open.close();
        throw error;
      }
    })
    .catch((error: unknown) => {
      hub = null;
      throw error;
    });
  return hub;
}

export async function hermes(botId?: string): Promise<HermesHub> {
  const current = await primary();
  if (botId !== undefined) {
    await activeBinding(db, botId);
    await verifyTargets(current);
    bindingOf(current, botId);
  }
  return current;
}

export async function closeHermes(): Promise<void> {
  closed = true;
  const current = hub;
  hub = null;
  if (current) await (await current.catch(() => null))?.close();
}
