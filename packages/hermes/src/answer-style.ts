import { z } from "zod";

import type { HermesApi } from "./api";
import { assertProfileName } from "./profile-name";

/**
 * How a Bot answers, as its profile stores it for Novogent's plugin (`hermes-plugin/style.py`): the
 * names of a tone and a length, and rules in the person's words; "" for none. The API owns which
 * names there are.
 */
export interface StoredAnswerStyle {
  tone: string;
  length: string;
  rules: string;
}

const text = z.string().catch("");
/** A stored or received style; what is missing or is not text reads as none. */
export const storedAnswerStyleSchema: z.ZodType<StoredAnswerStyle> = z
  .object({ tone: text, length: text, rules: text })
  .catch({ tone: "", length: "", rules: "" });

// A plugin's own settings, which Hermes copies with a duplicated profile and keeps in an exported one.
const configSchema = z.object({
  plugins: z
    .object({
      entries: z
        .object({
          novogent: z
            .object({ settings: z.object({ answer_style: z.unknown() }).partial().nullish() })
            .nullish(),
        })
        .nullish(),
    })
    .nullish(),
});

/** How the Bot answers, read from its configuration. */
export async function readAnswerStyle(
  api: Pick<HermesApi, "request">,
  profile: string,
): Promise<StoredAnswerStyle> {
  assertProfileName(profile);
  const config = await api.request("GET", "/api/config", { profile, schema: configSchema });
  return storedAnswerStyleSchema.parse(config.plugins?.entries?.novogent?.settings?.answer_style);
}

/** Saves how the Bot answers; Hermes merges the body into the profile's configuration. */
export async function saveAnswerStyle(
  api: Pick<HermesApi, "request">,
  profile: string,
  { tone, length, rules }: StoredAnswerStyle,
): Promise<void> {
  assertProfileName(profile);
  await api.request("PUT", "/api/config", {
    profile,
    body: {
      config: {
        plugins: { entries: { novogent: { settings: { answer_style: { tone, length, rules } } } } },
      },
    },
    schema: z.object({ ok: z.literal(true) }),
  });
}

export const sameStoredStyle = (a: StoredAnswerStyle, b: StoredAnswerStyle) =>
  a.tone === b.tone && a.length === b.length && a.rules === b.rules;
