import { z } from "zod";

import type { HermesHub } from "./hub";

// Hermes keeps a Bot's browser profile and no list of the websites it is signed in to, so Novogent's
// plugin keeps the list and clears one site over the browser's own protocol (`hermes-plugin/sign_ins.py`).

const PATH = "/api/plugins/novogent/sign-ins";

const listSchema = z.object({
  /** False when this Bot's browser forgets everything between two sessions, or is not on this machine. */
  kept: z.boolean(),
  sites: z.array(
    z.object({
      site: z.string(),
      how: z.enum(["login", "person"]),
      at: z.number(),
      waiting: z.boolean(),
      also: z.array(z.string()),
    }),
  ),
});
const endedSchema = z.object({
  state: z.enum(["out", "waiting", "unknown"]),
  also: z.array(z.string()),
});

export type SignIns = z.infer<typeof listSchema>;
export type SignInEnd = z.infer<typeof endedSchema>;

export const listSignIns = (hub: HermesHub, profile: string): Promise<SignIns> =>
  hub.api.request("POST", `${PATH}/list`, { body: { profile }, schema: listSchema });

/** Notes that a person signed the Bot's browser in to a site; false when the browser keeps nothing. */
export const addSignIn = async (hub: HermesHub, profile: string, site: string): Promise<boolean> =>
  (
    await hub.api.request("POST", `${PATH}/add`, {
      body: { profile, site },
      schema: z.object({ kept: z.boolean() }),
    })
  ).kept;

/** Signs the Bot's browser out of a site, now or when it starts next (`waiting`). */
export const endSignIn = (hub: HermesHub, profile: string, site: string): Promise<SignInEnd> =>
  hub.api.request("POST", `${PATH}/end`, { body: { profile, site }, schema: endedSchema });
