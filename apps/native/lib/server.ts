import type { AppRouterClient } from "@novogent/api/routers/index";
import { accessStatusSchema } from "@novogent/api/schemas/access";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { type AppFit, appFit } from "@novogent/core/app-fit";
import { isAllowedOrigin } from "@novogent/core/server-address";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { fetch as expoFetch } from "expo/fetch";
import * as SecureStore from "expo-secure-store";

import { followCode, type Way } from "@/lib/updates";

const ADDRESS_KEY = "novogent.address";
const PROBE_TIMEOUT_MS = 8_000;

export type Found =
  | { ok: true; origin: string }
  | { ok: false; problem: "unreachable" | "notNovogent" };

/** The address of the workspace this phone opened last. */
export function storedAddress(): string | null {
  const origin = SecureStore.getItem(ADDRESS_KEY);
  return origin !== null && isAllowedOrigin(origin) ? origin : null;
}

export const storeAddress = (origin: string) => SecureStore.setItemAsync(ADDRESS_KEY, origin);
export const forgetAddress = () => SecureStore.deleteItemAsync(ADDRESS_KEY);

/** A client of the server at `origin`; `onAnswer` hears that something there answered at all. */
function clientOf(origin: string, onAnswer?: () => void): AppRouterClient {
  return createORPCClient(
    new RPCLink({
      url: `${origin}/rpc`,
      async fetch(request, init) {
        const response = await expoFetch(request.url, {
          ...init,
          body: await request.blob(),
          headers: request.headers,
          method: request.method,
          signal: request.signal,
          credentials: "omit",
        });
        onAnswer?.();
        return response;
      },
    }),
  );
}

/** What every Novogent has told a stranger since its first release, the versions apart. */
const novogentSchema = accessStatusSchema.partial({ version: true, oldestApp: true });

/** Asks for the one thing every Novogent tells a stranger. */
async function ask(origin: string) {
  let answered = false;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), PROBE_TIMEOUT_MS);
  try {
    const client = clientOf(origin, () => (answered = true));
    const told = novogentSchema.safeParse(
      await client.access.status(undefined, { signal: abort.signal }),
    );
    return { answered, status: told.success ? told.data : null };
  } catch {
    return { answered, status: null };
  } finally {
    clearTimeout(timer);
  }
}

/** Takes the first candidate where Novogent answers, of whatever version. */
export async function findServer(candidates: readonly string[]): Promise<Found> {
  let answered = false;
  for (const origin of candidates) {
    const told = await ask(origin);
    if (told.status) return { ok: true, origin };
    answered ||= told.answered;
  }
  return { ok: false, problem: answered ? "notNovogent" : "unreachable" };
}

export interface Read {
  fit: AppFit | "unreachable";
  /** How an app that is too old gets newer code. */
  way: Way;
}

/** Whether this app and the server at `origin` can work together; asked before anything else. */
export async function readFit(origin: string): Promise<Read> {
  const { status } = await ask(origin);
  if (!status) return { fit: "unreachable", way: "install" };
  const fit = appFit(NOVOGENT_VERSION, status);
  return { fit, way: await followCode(origin, status, fit) };
}
