import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import { assertProfileName } from "./profile-name";

const text = z.string().nullish();
const sessionSchema = z.object({
  id: z.string(),
  source: text,
  created_source: text,
  user_id: text,
  chat_id: text,
  chat_type: text,
});

/** Who a stored session is with on a messaging app, by Hermes's own record. */
export interface SessionPeer {
  source: string | null;
  /** Where the session began, which stays when a person goes on with it in another app. */
  createdSource: string | null;
  userId: string | null;
  chatId: string | null;
  /** `dm` for a direct message. */
  chatType: string | null;
}

/** What Hermes calls the session a Bot sits in a group with; nobody can give it to another one. */
export const ROOM_SOURCE = "bot_room";

/**
 * What Hermes calls a session that no messaging app brought; the app's own name is any other. Hermes
 * writes `import`, `recovered` and `unknown` when it has no source, so those may be an app's too.
 */
export const OWN_SOURCES: readonly string[] = [
  "",
  "local",
  "cli",
  "tui",
  "gui",
  "desktop",
  "codex",
  "acp",
  "oneshot",
  "tool",
  "gateway",
  "kanban",
  "cron",
  "subagent",
  ROOM_SOURCE,
  "a2a",
  "api_server",
  "webhook",
  "msgraph_webhook",
];

/** Whether a messaging app brought the session, whose writers have no account here. */
export const fromMessagingApp = (source: string | null | undefined): boolean =>
  !OWN_SOURCES.includes((source ?? "").trim().toLowerCase());

/** A stored session's row, hidden and archived ones included; null when the profile holds none. */
async function sessionRow(api: Pick<HermesApi, "request">, profile: string, id: string) {
  assertProfileName(profile);
  try {
    const session = await api.request("GET", `/api/sessions/${encodeURIComponent(id)}`, {
      profile,
      schema: sessionSchema,
    });
    // Hermes also answers the only session whose id begins with this one.
    return session.id === id ? session : null;
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 404) return null;
    throw error;
  }
}

/**
 * Where a stored session of the profile comes from: a messaging app's name, `bot_room`, or one of
 * Hermes's own. Null when the profile holds no such session.
 */
export async function sessionSource(
  api: Pick<HermesApi, "request">,
  profile: string,
  id: string,
): Promise<string | null> {
  const row = await sessionRow(api, profile, id);
  return row && (row.source ?? "");
}

/** Who a stored session of the profile is with; null when the profile holds no such session. */
export async function sessionPeer(
  api: Pick<HermesApi, "request">,
  profile: string,
  id: string,
): Promise<SessionPeer | null> {
  const row = await sessionRow(api, profile, id);
  return (
    row && {
      source: row.source ?? null,
      createdSource: row.created_source ?? null,
      userId: row.user_id ?? null,
      chatId: row.chat_id ?? null,
      chatType: row.chat_type ?? null,
    }
  );
}
