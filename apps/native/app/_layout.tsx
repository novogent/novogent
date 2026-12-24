import "@/global.css";
import { I18nextProvider } from "@novogent/i18n";
import { FacePainter } from "@novogent/ui-native/components/face-painter";
import { ToastProvider } from "@novogent/ui-native/components/toast";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { StatusBar } from "react-native";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { useUniwind } from "uniwind";

import { LockCover } from "@/components/lock-cover";
import { emptyTemporaryFiles } from "@/lib/temporary-files";
import { words } from "@/lib/words";

export default function Layout() {
  const { theme } = useUniwind();
  useEffect(() => SplashScreen.hide(), []);
  useEffect(() => emptyTemporaryFiles(), []);
  return (
    <I18nextProvider i18n={words()}>
      <StatusBar barStyle="auto" />
      <KeyboardProvider>
        <ToastProvider>
          {/* On iOS each screen owns the clock's colour, which otherwise follows the phone's theme. */}
          <Stack
            screenOptions={{
              headerShown: false,
              statusBarStyle: theme === "dark" ? "light" : "dark",
            }}
          />
        </ToastProvider>
        <FacePainter />
        <LockCover />
      </KeyboardProvider>
    </I18nextProvider>
  );
}
