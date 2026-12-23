import { z } from "zod";

import { isAllowedOrigin } from "@novogent/core/server-address";

export type ProbeResult =
  | { ok: true; origin: string }
  | { ok: false; problem: "unreachable" | "not-novogent" };

/** The web app's install manifest names it; any other answer is some other site. */
const manifestSchema = z.object({ name: z.literal("Novogent") });

const TIMEOUT_MS = 8_000;

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Asks each candidate origin for the Novogent web app's manifest and answers with the first that
 * is Novogent, at the origin it ends at after redirects (http to https, say). `fetcher` is
 * Electron's `net.fetch` in the app, so proxies and the system's certificates apply.
 */
export async function probeServer(
  candidates: readonly string[],
  fetcher: Fetcher,
  timeoutMs = TIMEOUT_MS,
): Promise<ProbeResult> {
  let answered = false;
  for (const origin of candidates) {
    let response: Response;
    try {
      response = await fetcher(`${origin}/manifest.webmanifest`, {
        redirect: "follow",
        headers: { accept: "application/manifest+json, application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      continue;
    }
    answered = true;
    if (!response.ok) continue;
    const body: unknown = await response.json().catch(() => null);
    if (!manifestSchema.safeParse(body).success) continue;
    const landed = URL.canParse(response.url) ? new URL(response.url).origin : origin;
    if (isAllowedOrigin(landed)) return { ok: true, origin: landed };
  }
  return { ok: false, problem: answered ? "not-novogent" : "unreachable" };
}
