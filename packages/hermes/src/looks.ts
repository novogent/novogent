import { z } from "zod";

import type { HermesApi } from "./api";
import { assertProfileName } from "./profile-name";

/**
 * Whether a Bot looks at its finished documents before it hands them over, a setting of Novogent's
 * plugin in its profile. On until somebody turns it off.
 */
const configSchema = z.object({
  plugins: z
    .object({
      entries: z
        .object({
          novogent: z
            .object({ settings: z.object({ look_at_documents: z.unknown() }).partial().nullish() })
            .nullish(),
        })
        .nullish(),
    })
    .nullish(),
});

export async function readLooks(
  api: Pick<HermesApi, "request">,
  profile: string,
): Promise<boolean> {
  assertProfileName(profile);
  const config = await api.request("GET", "/api/config", { profile, schema: configSchema });
  return config.plugins?.entries?.novogent?.settings?.look_at_documents !== false;
}

/** Saves the choice; Hermes merges the body into the profile's configuration. */
export async function saveLooks(
  api: Pick<HermesApi, "request">,
  profile: string,
  on: boolean,
): Promise<void> {
  assertProfileName(profile);
  await api.request("PUT", "/api/config", {
    profile,
    body: {
      config: { plugins: { entries: { novogent: { settings: { look_at_documents: on } } } } },
    },
    schema: z.object({ ok: z.literal(true) }),
  });
}
