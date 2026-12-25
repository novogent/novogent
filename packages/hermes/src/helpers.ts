import { z } from "zod";

import type { HermesApi } from "./api";
import { assertProfileName } from "./profile-name";

// The helpers a Bot sent off, beyond what Hermes's gateway serves of them. Its live list, stop, words
// and stored steps are on `BotConnection`; Novogent's plugin reads the rest out of Hermes's ledger.

const PLUGIN = "/api/plugins/novogent/helpers";
type Api = { api: Pick<HermesApi, "request"> };

/** A helper a limit or a restart cut off, which Hermes continues by itself. */
export interface WaitingHelper {
  id: string;
  goal: string;
  /** When it goes on, in epoch milliseconds; null for as soon as Hermes is back up. */
  at: number | null;
}

/** The helpers of one chat that wait to be continued; none while the Bot's setting is off. */
export async function waitingHelpers(
  hub: Api,
  profile: string,
  session: string,
): Promise<WaitingHelper[]> {
  assertProfileName(profile);
  const { helpers } = await hub.api.request("POST", `${PLUGIN}/waiting`, {
    body: { profile, session },
    schema: z.object({
      helpers: z.array(
        z.object({ id: z.string(), goal: z.string(), at: z.number().nullable() }).strict(),
      ),
    }),
  });
  return helpers.map((each) => ({ ...each, at: each.at === null ? null : each.at * 1000 }));
}

/** Calls off a waiting helper for good; false when it no longer waited or is not of this chat. */
export async function cancelWaiting(
  hub: Api,
  profile: string,
  session: string,
  helper: string,
): Promise<boolean> {
  assertProfileName(profile);
  const { cancelled } = await hub.api.request("POST", `${PLUGIN}/cancel`, {
    body: { profile, session, helper },
    schema: z.object({ cancelled: z.boolean() }),
  });
  return cancelled;
}

/** A helper as a report names it: the batch it was sent off with and its place in it. */
export interface HelperPlace {
  batch: string;
  index: number;
}

/** The id of the helper a report names; null once Hermes has forgotten the batch. */
export async function reportedHelper(
  hub: Api,
  profile: string,
  { batch, index }: HelperPlace,
): Promise<string | null> {
  assertProfileName(profile);
  const { helper } = await hub.api.request("POST", `${PLUGIN}/reported`, {
    body: { profile, batch, index },
    schema: z.object({ helper: z.string().nullable() }),
  });
  return helper;
}
