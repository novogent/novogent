import { turnOff } from "@/components/notifications/device";
import { authClient } from "./auth-client";
import { forgetSession } from "./session";

/** Forget pending taps before the session disappears and unregister while it can still authorize it. */
export async function leaveSession() {
  await turnOff().catch(() => undefined);
  const result = await authClient.signOut().catch(() => null);
  if (result && !result.error) forgetSession();
  return result;
}
