import { passkeyClient } from "@better-auth/passkey/client";
import { deviceAuthorizationClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { SERVER_URL } from "./server-url";

/** Passkey challenge requests sent and not yet answered. */
const challenges = new Set<Promise<Response>>();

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
  }
  return answer;
};

/** Resolves once no passkey challenge request is on its way, so the next one is the newest. */
export async function passkeyChallengesSettled(): Promise<void> {
  await Promise.allSettled(challenges);
}

export const authClient = createAuthClient({
  baseURL: SERVER_URL,
  fetchOptions: { customFetchImpl: trackedFetch },
  plugins: [passkeyClient(), deviceAuthorizationClient()],
});
