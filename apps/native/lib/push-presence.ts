import type { AppRouterClient } from "@novogent/api/routers/index";
import { PresenceTracker } from "@novogent/core";
import { AppState } from "react-native";

import { keptPush, onPushChange } from "./push-store";

let current: PresenceTracker | null = null;

/** The person touched the app. The shell's outermost view hears it of every page. */
export const touched = () => current?.touch();

/**
 * Starts telling the server where the person is (packages/core's presence model), from the app
 * coming to the front and the touches in it, with notifications on or not.
 */
export function startPresence(client: AppRouterClient, workspace: string) {
  const presence = new PresenceTracker({
    tab: `${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
    front: AppState.currentState === "active",
    send: (message) => void client.notifications.presence(message).catch(() => undefined),
  });
  const follow = () => presence.setDevice(keptPush(workspace).device ?? null);
  const app = AppState.addEventListener("change", (state) => {
    presence.setFront(state === "active");
    if (state === "active") {
      presence.start();
      presence.touch();
    } else if (state === "background") {
      // The system stops the app's code at any time from here, so the server is told now.
      presence.leave();
    }
  });
  follow();
  const unsubscribe = onPushChange(follow);
  presence.start();
  current = presence;
  return {
    presence,
    stop: () => {
      app.remove();
      unsubscribe();
      presence.leave();
      if (current === presence) current = null;
    },
  };
}
