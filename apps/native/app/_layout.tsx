import "@/global.css";
import { I18nextProvider } from "@novogent/i18n";
import { FacePainter } from "@novogent/ui-native/components/face-painter";
import { ToastProvider } from "@novogent/ui-native/components/toast";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import * as SystemUI from "expo-system-ui";
import { useEffect, useMemo } from "react";
import { StatusBar } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { useCSSVariable, useUniwind } from "uniwind";

import { LockCover } from "@/components/lock-cover";
import { emptyTemporaryFiles } from "@/lib/temporary-files";
import { words } from "@/lib/words";

export default function Layout() {
  const { theme } = useUniwind();
  const ground = String(useCSSVariable("--color-bg"));
  // What stands behind a page: it shows at the round corners of one that slides in or out.
  const behind = useMemo(() => {
    const base = theme === "dark" ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: ground } };
  }, [theme, ground]);
  useEffect(() => void SystemUI.setBackgroundColorAsync(ground), [ground]);
  useEffect(() => SplashScreen.hide(), []);
  useEffect(() => emptyTemporaryFiles(), []);
  return (
    <I18nextProvider i18n={words()}>
      <StatusBar barStyle="auto" />
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardProvider>
          <ToastProvider>
            {/* On iOS each screen owns the clock's colour, which otherwise follows the phone's theme. */}
            <ThemeProvider value={behind}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  statusBarStyle: theme === "dark" ? "light" : "dark",
                }}
              />
            </ThemeProvider>
          </ToastProvider>
          <FacePainter />
          <LockCover />
        </KeyboardProvider>
      </GestureHandlerRootView>
    </I18nextProvider>
  );
}
