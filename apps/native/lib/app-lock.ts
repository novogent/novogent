import * as LocalAuthentication from "expo-local-authentication";
import * as ScreenCapture from "expo-screen-capture";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";

import { emptyOpenedFiles } from "./temporary-files";

// The app lock. While it is on, the system shows no picture of the app in the app switcher, and an
// app that was in the background opens only after the phone knows the person by face, fingerprint or
// its passcode.

const KEY = "novogent.lock";

interface Lock {
  on: boolean;
  /** Waits for the person to show who they are. */
  locked: boolean;
}

const on = SecureStore.getItem(KEY) === "on";
let lock: Lock = { on, locked: on };
const listeners = new Set<() => void>();
function change(next: Partial<Lock>) {
  lock = { ...lock, ...next };
  for (const listener of listeners) listener();
}

/** Android can hide the app from the switcher only together with screenshots. */
async function hide(hidden: boolean): Promise<void> {
  if (Platform.OS === "android")
    await (hidden
      ? ScreenCapture.preventScreenCaptureAsync()
      : ScreenCapture.allowScreenCaptureAsync());
  else
    await (hidden
      ? ScreenCapture.enableAppSwitcherProtectionAsync(1)
      : ScreenCapture.disableAppSwitcherProtectionAsync());
}
if (on) void hide(true);

// Android asks for the passcode on a screen of its own, which must not lock the app again.
let asking = false;
AppState.addEventListener("change", (state) => {
  if (state === "background" && lock.on && !asking) {
    change({ locked: true });
    emptyOpenedFiles();
  }
});

export function useAppLock(): Lock {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => lock,
  );
}

async function known(promptMessage: string, cancelLabel: string): Promise<boolean> {
  if (asking) return false;
  asking = true;
  try {
    return (await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel })).success;
  } finally {
    asking = false;
  }
}

/** Whether the phone has a passcode, a face or a fingerprint to ask for. */
const canAsk = async () =>
  (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;

/**
 * Asks who is there and opens the app. It also opens on a phone whose passcode was taken away:
 * that needed the passcode, and nothing else could open the app any more.
 */
export async function unlock(message: string, cancel: string): Promise<void> {
  if (!(await canAsk()) || (await known(message, cancel))) change({ locked: false });
}

/** Turns the lock on or off once the phone knew the person. */
export async function setAppLock(
  next: boolean,
  message: string,
  cancel: string,
): Promise<"done" | "refused" | "noPasscode"> {
  if (next && !(await canAsk())) return "noPasscode";
  if (!(await known(message, cancel))) return "refused";
  await hide(next);
  if (next) await SecureStore.setItemAsync(KEY, "on");
  else await SecureStore.deleteItemAsync(KEY);
  change({ on: next, locked: false });
  return "done";
}
