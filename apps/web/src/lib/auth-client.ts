import { passkeyClient } from "@better-auth/passkey/client";
import { deviceAuthorizationClient, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { SERVER_URL } from "./server-url";

/** Passkey challenge requests sent and not yet answered. */
const challenges = new Set<Promise<Response>>();
/** The ones a newer prompt replaced: their answer starts no prompt of its own. */
const replaced = new WeakSet<Promise<Response>>();

// The server keeps one passkey challenge per browser, set by whichever request it answered last,
// so a prompt started while another request is on its way would be checked against the wrong one.
const trackedFetch: typeof fetch = (input, init) => {
  const answer = fetch(input, init);
  const url = input instanceof Request ? input.url : String(input);
  if (url.includes("/passkey/generate-authenticate-options")) {
    challenges.add(answer);
    answer.then(
      () => challenges.delete(answer),
      () => challenges.delete(answer),
    );
    return answer.then((response) =>
      replaced.has(answer) ? new Response(null, { status: 409 }) : response,
    );
  }
  return answer;
};

/**
 * Drops the passkey prompts whose challenge is still on its way, and resolves once none is, so the
 * next challenge is the newest.
 */
export async function replacePasskeyChallenges(): Promise<void> {
  for (const answer of challenges) replaced.add(answer);
  await Promise.allSettled(challenges);
}

export const authClient = createAuthClient({
  baseURL: SERVER_URL,
  fetchOptions: { customFetchImpl: trackedFetch },
  plugins: [passkeyClient(), deviceAuthorizationClient(), twoFactorClient()],
});

/** Whether the password was right and the account's authenticator app is asked for its code next. */
export const asksForCode = (answer: object | null): boolean =>
  answer !== null && Reflect.get(answer, "twoFactorRedirect") === true;
