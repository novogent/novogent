import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import { assertProfileName } from "./profile-name";

const sessionSchema = z.object({ id: z.string(), source: z.string().nullish() });

/** What Hermes calls the session a Bot sits in a group with; nobody can give it to another one. */
export const ROOM_SOURCE = "bot_room";

/**
 * Where a stored session of the profile comes from, hidden and archived ones included: a messaging
 * app's name, `bot_room`, or one of Hermes's own. Null when the profile holds no such session.
 */
export async function sessionSource(
  api: Pick<HermesApi, "request">,
  profile: string,
  id: string,
): Promise<string | null> {
  assertProfileName(profile);
  try {
    const session = await api.request("GET", `/api/sessions/${encodeURIComponent(id)}`, {
      profile,
      schema: sessionSchema,
    });
    // Hermes also answers the only session whose id begins with this one.
    return session.id === id ? (session.source ?? "") : null;
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 404) return null;
    throw error;
  }
}
