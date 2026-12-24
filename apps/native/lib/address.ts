import { APP_ORIGIN } from "@novogent/api/schemas/live-socket";
import { addressProof, endProof } from "@novogent/core/address-proof";
import { sessionTokenOf } from "@novogent/core/cookies";
import { uuid } from "expo";
import { fetch } from "expo/fetch";
import { z } from "zod";

import { findServer } from "@/lib/server";
import { forgetSession, moveWorkspace, sessionOf, type Workspace } from "@/lib/workspaces";

// A workspace may answer at a home address and at one outside. A certificate proves the outside
// one. A home address proves nothing: on another network another machine holds it. So the sign-in
// goes to a plain address only after the server there showed that it knows it.

const PROOF_MS = 2_500;
/** How long an answer from outside waits for the home address, which is faster and needs no line. */
const HOME_LEAD_MS = 600;

/** Where the sign-in may go now; `null` while that is being asked, or when nothing answered. */
export interface Door {
  origin: () => string | null;
  /** Waits while the address is being asked; rejects when no address answered. */
  wait: () => Promise<string>;
  /** Asks again, after the phone changed its network or came back. */
  settle: (options?: { shut?: boolean }) => Promise<string | null>;
  listen: (listener: () => void) => () => void;
}

const isPlain = (origin: string) => origin.startsWith("http:");
const answerSchema = z.object({ proof: z.string().optional(), ended: z.string().optional() });

/**
 * What the server at a plain address knows of the sign-in, without telling it the sign-in. Any
 * machine can say that it is over, and would be shown the password next, so that is proven too.
 */
async function told(
  origin: string,
  { session, end, token }: { session: string; end: string | undefined; token: string },
): Promise<"known" | "ended" | null> {
  const nonce = uuid.v4();
  try {
    const response = await fetch(`${origin}/api/auth/phone/prove`, {
      method: "POST",
      headers: { "content-type": "application/json", "expo-origin": APP_ORIGIN },
      body: JSON.stringify({ session, nonce, origin }),
      credentials: "omit",
      signal: AbortSignal.timeout(PROOF_MS),
    });
    if (!response.ok) return null;
    const { proof, ended } = answerSchema.parse(await response.json());
    if (proof) return proof === addressProof(token, origin, nonce) ? "known" : null;
    return ended && end && ended === endProof(end, origin, nonce) ? "ended" : null;
  } catch {
    return null;
  }
}

/** The first address for which `works` holds, or null when it holds for none. */
const firstOf = (origins: readonly string[], works: (origin: string) => Promise<boolean>) =>
  Promise.any(
    origins.map(async (origin) => {
      if (await works(origin)) return origin;
      throw new Error("no answer");
    }),
  ).catch(() => null);

/** The address to use here: the home one when it proves itself, else one with a certificate. */
async function choose({ id, origin, addresses, session, end }: Workspace): Promise<string | null> {
  const token = sessionTokenOf((await sessionOf(id)) ?? "");
  // Nobody is signed in, or the sign-in is of this moment, at the address the person chose.
  if (!token || !session) return origin;
  let over: string | null = null;
  const home = firstOf(addresses.filter(isPlain), async (each) => {
    const answer = await told(each, { session, end, token });
    if (answer === "ended") over = each;
    return answer === "known";
  });
  const outside = firstOf(
    addresses.filter((each) => !isPlain(each)),
    async (each) => (await findServer([each])).ok,
  );
  const patient = outside.then(async (found) => {
    if (found) await new Promise((wake) => setTimeout(wake, HOME_LEAD_MS));
    return found;
  });
  const found = await Promise.race([
    home.then((at) => at ?? outside),
    patient.then((at) => at ?? home),
  ]);
  if (found || !over) return found;
  // Closed from another device: the person signs in again, at the server that proved it.
  await forgetSession(id);
  return over;
}

function createDoor(id: string, latest: () => Workspace): Door {
  let at: string | null = null;
  let asking: Promise<string | null> | null = null;
  /** Counts the times the door was shut, so an answer from the network before is not used. */
  let turn = 0;
  const listeners = new Set<() => void>();
  const put = (origin: string | null) => {
    if (at === origin) return;
    at = origin;
    for (const listener of listeners) listener();
  };
  const settle: Door["settle"] = ({ shut = false } = {}) => {
    // A home address proved itself on the network the phone was in, which may be another by now.
    if (shut || (!asking && at && isPlain(at))) {
      turn += 1;
      asking = null;
      put(null);
    }
    if (asking) return asking;
    const mine = turn;
    const asked: Promise<string | null> = choose(latest()).then((origin) => {
      if (mine !== turn) return settle();
      asking = null;
      put(origin);
      if (origin) moveWorkspace(id, origin);
      return origin;
    });
    asking = asked;
    return asked;
  };
  return {
    origin: () => at,
    wait: async () => {
      const origin = at ?? (await settle());
      if (!origin) throw new TypeError("Network request failed");
      return origin;
    },
    settle,
    listen: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

interface Known {
  door: Door;
  workspace: Workspace;
}
const doors = new Map<string, Known>();

/** The door of a workspace, one for as long as the app lives. */
export function doorOf(workspace: Workspace): Door {
  const known = doors.get(workspace.id);
  if (known) {
    known.workspace = workspace;
    return known.door;
  }
  const entry: Known = {
    workspace,
    door: createDoor(workspace.id, () => entry.workspace),
  };
  doors.set(workspace.id, entry);
  return entry.door;
}
