import { z } from "zod";

import type { HermesHub } from "./hub";
import { writePlatform } from "./messaging";
import { assertProfileName } from "./profile-name";

// Hermes believes who wrote a mail only once it knows the name the Bot's mail server signs its
// checks with, and drops every mail until then. Novogent's plugin reads that name from the mailbox.

/** Hermes's id for the platform and the setting that holds the name. */
export const EMAIL = "email";
export const MAIL_SERVER_KEY = "EMAIL_AUTHSERV_ID";
/** A change of one of these can put the Bot behind another mail server. */
export const MAIL_ACCOUNT_KEYS: readonly string[] = ["EMAIL_ADDRESS", "EMAIL_IMAP_HOST"];

const LOOK_MS = 60_000;
const receiverSchema = z.object({
  state: z.enum(["off", "set", "found", "missing"]),
  name: z.string().nullable(),
});

const askReceiver = (
  hub: HermesHub,
  profile: string,
  search: "none" | "missing" | "again",
): Promise<z.infer<typeof receiverSchema>> => {
  assertProfileName(profile);
  return hub.api.request("POST", "/api/plugins/novogent/email/receiver", {
    body: { profile, search },
    schema: receiverSchema,
    timeoutMs: LOOK_MS,
  });
};

/** Whether Hermes drops every mail to this Bot because it cannot tell who wrote one. */
export async function dropsAllMail(hub: HermesHub, profile: string): Promise<boolean> {
  return (await askReceiver(hub, profile, "none")).state === "missing";
}

/**
 * Finds the mail server's name and saves it when none is saved, or always after the account
 * changed (`again`), when a name that no longer holds is removed. `known` is false while Hermes
 * still drops every mail; the check of senders itself is never turned off.
 */
export async function learnMailServer(
  hub: HermesHub,
  profile: string,
  again = false,
): Promise<{ known: boolean; hotServed: boolean }> {
  const { state, name } = await askReceiver(hub, profile, again ? "again" : "missing").catch(
    (error: unknown) => {
      if (!again) throw error;
      return { state: "missing" as const, name: null };
    },
  );
  if (state === "found" && name) {
    const hotServed = await writePlatform(hub, profile, EMAIL, {
      env: { [MAIL_SERVER_KEY]: name },
    });
    return { known: true, hotServed };
  }
  if (state !== "missing") return { known: true, hotServed: true };
  const hotServed = again
    ? await writePlatform(hub, profile, EMAIL, { clear: [MAIL_SERVER_KEY] })
    : true;
  return { known: false, hotServed };
}
