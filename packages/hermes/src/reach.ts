import { z } from "zod";

import type { HermesApi } from "./api";
import { assertProfileName } from "./profile-name";

/**
 * What a Bot may use in a conversation: its computer, its signed-in accounts and the working folder.
 * Novogent's plugin reads it before each tool call (`hermes-plugin/reach.py`).
 */
const reachSchema = z.strictObject({
  computer: z.boolean(),
  accounts: z.boolean(),
  files: z.boolean(),
});
export type ChatReach = z.infer<typeof reachSchema>;

const configSchema = z.object({
  plugins: z
    .object({
      entries: z
        .object({
          novogent: z
            .object({
              settings: z
                .object({ chat_reach: reachSchema.nullish().catch(null) })
                .partial()
                .nullish(),
            })
            .nullish(),
        })
        .nullish(),
    })
    .nullish(),
});

const isSet = async (api: Pick<HermesApi, "request">, profile: string, reach: ChatReach) => {
  const { plugins } = await api.request("GET", "/api/config", { profile, schema: configSchema });
  const held = plugins?.entries?.novogent?.settings?.chat_reach;
  return (
    held?.computer === reach.computer &&
    held.accounts === reach.accounts &&
    held.files === reach.files
  );
};

/** Brings the profile to `reach`; throws unless Hermes then holds it. */
export async function setChatReach(
  api: Pick<HermesApi, "request">,
  profile: string,
  reach: ChatReach,
): Promise<void> {
  assertProfileName(profile);
  if (await isSet(api, profile, reach)) return;
  await api.request("PUT", "/api/config", {
    profile,
    body: {
      config: { plugins: { entries: { novogent: { settings: { chat_reach: reach } } } } },
    },
    schema: z.object({ ok: z.literal(true) }),
  });
  if (!(await isSet(api, profile, reach)))
    throw new Error("Hermes did not keep what the Bot may use in conversations.");
}
