import { z } from "zod";

import type { HermesApi } from "./api";
import { assertProfileName } from "./profile-name";

// The helpers a Bot sent off, beyond what Hermes's gateway serves of them. Its live list, stop, words
// and stored steps are on `BotConnection`; Novogent's plugin reads the rest out of Hermes's ledger.

/** A helper as a report names it: the batch it was sent off with and its place in it. */
export interface HelperPlace {
  batch: string;
  index: number;
}

/** The id of the helper a report names; null once Hermes has forgotten the batch. */
export async function reportedHelper(
  hub: { api: Pick<HermesApi, "request"> },
  profile: string,
  { batch, index }: HelperPlace,
): Promise<string | null> {
  assertProfileName(profile);
  const { helper } = await hub.api.request("POST", "/api/plugins/novogent/helpers/reported", {
    body: { profile, batch, index },
    schema: z.object({ helper: z.string().nullable() }),
  });
  return helper;
}
