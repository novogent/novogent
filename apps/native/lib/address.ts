import { APP_ORIGIN } from "@novogent/api/schemas/live-socket";
import { addressProof, endProof } from "@novogent/core/address-proof";
import { sessionTokenOf } from "@novogent/core/cookies";
import { uuid } from "expo";
import { fetch } from "expo/fetch";
import { z } from "zod";

import { findServer } from "@/lib/server";
import {
  forgetSession,
  knownWorkspace,
  moveWorkspace,
  sessionOf,
  type Workspace,
  workspaceAt,
} from "@/lib/workspaces";

// A workspace may answer at a home address and at one outside. A home address proves nothing: on
// another network another machine holds it. A certificate proves an outside one, but a server can
// name somebody else's among its own. So the sign-in goes to an address the person did not choose
// only after the server there showed that it knows it.

const PROOF_MS = 2_500;
/** The way to an outside address may be a slow line. */
const OUTSIDE_PROOF_MS = 8_000;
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
 * What the server at an address knows of the sign-in, without telling it the sign-in. Any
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
      signal: AbortSignal.timeout(isPlain(origin) ? PROOF_MS : OUTSIDE_PROOF_MS),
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

/**
 * The workspace of this phone whose server is at `origin`: the one in use there, or one that lists
 * the address and whose sign-in the server there knows.
 */
export async function workspaceBehind(origin: string): Promise<Workspace | undefined> {
  const { workspace } = workspaceAt(origin);
  if (!workspace || workspace.origin === origin) return workspace;
  const { id, session, end } = workspace;
  const token = sessionTokenOf((await sessionOf(id)) ?? "");
  if (!token || !session) return undefined;
  return (await told(origin, { session, end, token })) === "known" ? workspace : undefined;
}

/** The address to use here: the home one when it proves itself, else one outside. */
async function choose({ id, origin, addresses, session, end }: Workspace): Promise<string | null> {
  const token = sessionTokenOf((await sessionOf(id)) ?? "");
  // Nobody is signed in, or the sign-in is of this moment, at the address the person chose.
  if (!token || !session) return origin;
  let over: string | null = null;
  const proves = async (each: string) => {
    const answer = await told(each, { session, end, token });
    if (answer === "ended") over = each;
    return answer === "known";
  };
  const home = firstOf(addresses.filter(isPlain), proves);
  const outside = firstOf(
    addresses.filter((each) => !isPlain(each)),
    async (each) => (each === origin ? (await findServer([each])).ok : proves(each)),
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

const doors = new Map<string, Door>();

/** The door of a workspace, one for as long as the app lives. */
export function doorOf(workspace: Workspace): Door {
  const { id } = workspace;
  const known = doors.get(id);
  if (known) return known;
  // Read anew each time: the server may have told the phone of another address since.
  const door = createDoor(id, () => knownWorkspace(id) ?? workspace);
  doors.set(id, door);
  return door;
}
