import "@/lib/engine";
import "expo-router/entry";
import * as SplashScreen from "expo-splash-screen";
import { AppRegistry } from "react-native";

import { setDirection } from "@/lib/direction";
import { loadFonts } from "@/lib/fonts";
import { deviceLanguage } from "@/lib/language";
import { loadWords } from "@/lib/words";

// `expo-updates` takes the first thing drawn for a start that worked, and leaves only code behind
// that crashed before it (ADR-033). The router draws an empty frame before it loads a screen, so the
// first screen's code runs here, and nothing is drawn until it did. The splash screen stays over it.
void SplashScreen.preventAutoHideAsync();
const draw = AppRegistry.getRunnable("main");
if (!draw) throw new Error("expo-router registered no app.");

/** Whether the first screen can be drawn: Metro answers for code that threw without its exports. */
async function load(): Promise<boolean> {
  if (!(await setDirection(deviceLanguage()))) return false;
  const screens: { default?: unknown }[] = [
    await import("@/app/_layout"),
    await import("@/app/(app)/_layout"),
    await import("@/app/(app)/(tabs)/_layout"),
    await import("@/app/(app)/(tabs)/index"),
  ];
  await Promise.all([loadWords(), loadFonts()]);
  return screens.every((screen) => screen.default !== undefined);
}

// The imports wait for this call: one that threw while this file runs would leave the router's own
// runnable in place, which draws.
AppRegistry.registerRunnable("main", (...given: Parameters<typeof draw>) => {
  load()
    .then((ready) => {
      if (ready) draw(...given);
    })
    // Out of the promise, so that it counts as a crash and not as an unhandled rejection.
    .catch((error: unknown) =>
      setTimeout(() => {
        throw error;
      }),
    );
});

// A notification's press may start the app, and its button runs with no screen at all. Neither may
// keep the app from opening, so both load on their own.
AppRegistry.registerHeadlessTask("NovogentAnswer", () => async (press) => {
  await (await import("@/lib/push-start")).answerPress(press);
});
AppRegistry.registerHeadlessTask("NovogentStop", () => async (press) => {
  await (await import("@/lib/stop-work")).stopWork(press);
});
void import("@/lib/push-start");
