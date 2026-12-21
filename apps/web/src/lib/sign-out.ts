import { turnOff } from "@/components/notifications/device";
import { authClient } from "./auth-client";

/** Forget pending taps before the session disappears and unregister while it can still authorize it. */
export async function leaveSession() {
  await turnOff().catch(() => undefined);
  return authClient.signOut().catch(() => null);
}
