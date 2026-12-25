import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { z } from "zod";

import { carrier } from "./push-carrier";

// What a person chose about notifications in each workspace of this phone, beside its sign-in.

const keyOf = (workspace: string) => `novogent.push.${workspace}`;

const keptSchema = z.object({
  /** Undefined until the person chose. */
  choice: z.enum(["on", "off"]).optional(),
  /** The id the workspace's server gave this phone; an iPhone has none while only the open app writes its notes. */
  device: z.string().optional(),
});
export type KeptPush = z.infer<typeof keptSchema>;

const known = new Map<string, KeptPush>();
const listeners = new Set<() => void>();
/** Counts the changes of mind, so that a sign-up under way sees that it is no longer wanted. */
let turn = 0;

function read(workspace: string): KeptPush {
  try {
    return keptSchema.parse(JSON.parse(SecureStore.getItem(keyOf(workspace)) ?? "{}"));
  } catch {
    return {};
  }
}

export function keptPush(workspace: string): KeptPush {
  const kept = known.get(workspace) ?? read(workspace);
  known.set(workspace, kept);
  return kept;
}

export function onPushChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useKeptPush = (workspace: string): KeptPush =>
  useSyncExternalStore(onPushChange, () => keptPush(workspace));

export function keepPush(workspace: string, kept: KeptPush): void {
  known.set(workspace, kept);
  SecureStore.setItem(keyOf(workspace), JSON.stringify(kept));
  for (const listener of listeners) listener();
}

export const pushTurn = () => turn;
export const nextPushTurn = () => (turn += 1);

/** Ends the phone's push address for the workspace and takes its notes away. */
export async function silencePush(workspace: string): Promise<void> {
  nextPushTurn();
  carrier?.forget(workspace);
  if (Platform.OS !== "ios") return;
  const shown = await Notifications.getPresentedNotificationsAsync();
  await Promise.all(
    shown
      .filter(({ request }) => request.content.data?.workspace === workspace)
      .map(({ request }) => Notifications.dismissNotificationAsync(request.identifier)),
  );
}

/** Forgets the workspace's notifications, as its sign-in ends; the server ends the device with it. */
export async function forgetPush(workspace: string): Promise<void> {
  known.set(workspace, {});
  await SecureStore.deleteItemAsync(keyOf(workspace));
  for (const listener of listeners) listener();
  await silencePush(workspace).catch(() => undefined);
}
