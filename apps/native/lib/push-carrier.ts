import type { PushAddress } from "@novogent/core";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { z } from "zod";

import { ApplePush, Push, type PushWords } from "@/modules/push";

/** What brings a push to this phone while the app is closed, and the keys it is read with. */
interface PushCarrier {
  /** This workspace's push address for a server's key; rejects when the carrier gives none. */
  register(workspace: string, sender: string): Promise<PushAddress>;
  /** From now on notes to `device`, the server's id of this phone, are shown. */
  keep(workspace: string, told: PushWords & { device: string }): void;
  /** Ends what is needed to read the workspace's notes. */
  forget(workspace: string): void;
}

/** The relay to Apple (ADR-018, `apps/relay`) this build names; one that names none signs up nowhere. */
const RELAY = process.env.EXPO_PUBLIC_NOVOGENT_RELAY;
const WAIT_MS = 15_000;

const answerSchema = z.object({ endpoint: z.url({ protocol: /^https$/ }) });

function throughApple(apple: NonNullable<typeof ApplePush>, relay: string): PushCarrier {
  return {
    async register(workspace, sender) {
      const { data: token } = await Notifications.getDevicePushTokenAsync();
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), WAIT_MS);
      try {
        const response = await fetch(`${relay}/subscribe`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token, environment: apple.environment(), sender }),
          signal: stop.signal,
        });
        if (!response.ok) throw new Error(`The relay answered ${response.status}`);
        const { endpoint } = answerSchema.parse(await response.json());
        return { endpoint, ...apple.keys(workspace) };
      } finally {
        clearTimeout(timer);
      }
    },
    // The extension knows a note as this sign-in's by the keys that open it.
    keep: () => undefined,
    forget: (workspace) => apple.forget(workspace),
  };
}

const throughPlay = (play: NonNullable<typeof Push>): PushCarrier => ({
  register: (workspace, sender) => play.register(workspace, sender),
  keep: (workspace, told) => play.keep(workspace, told),
  forget: (workspace) => play.forget(workspace),
});

/**
 * Null where nothing reaches a closed app: an app built before its part of `modules/push`, or for
 * an iPhone without a relay's address.
 */
export const carrier: PushCarrier | null =
  Platform.OS === "ios"
    ? ApplePush && RELAY
      ? throughApple(ApplePush, RELAY)
      : null
    : Push && throughPlay(Push);
