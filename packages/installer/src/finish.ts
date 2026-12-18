import { z } from "zod";

/** Asks the server's health route until it answers, or gives up after `timeoutMs`. */
export async function waitForServer(port: number, timeoutMs = 90_000): Promise<string | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
        signal: AbortSignal.timeout(3_000),
      });
      if (response.ok) {
        const body = (await response.json()) as { version?: unknown };
        return typeof body.version === "string" ? body.version : "";
      }
    } catch {
      // Still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  return null;
}

/**
 * Whether the installation still waits for its first account, through the public `access.status`
 * on the server's OpenAPI path; null when the server does not answer.
 */
export async function waitsForOwner(port: number): Promise<boolean | null> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api-reference/access/status`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(5_000),
    });
    const status = z
      .object({ signUp: z.enum(["owner", "invitation"]) })
      .safeParse(response.ok ? await response.json() : null);
    return status.success ? status.data.signUp === "owner" : null;
  } catch {
    return null;
  }
}

/** The sign-in page with the owner code in its fragment, which never reaches a server or a log. */
export const setupLink = (url: string, code: string) =>
  `${url.replace(/\/$/, "")}/login#owner=${encodeURIComponent(code)}`;
