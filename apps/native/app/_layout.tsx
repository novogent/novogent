import "@/global.css";
import { I18nextProvider } from "@novogent/i18n";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { StatusBar } from "react-native";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { words } from "@/lib/words";

export default function Layout() {
  useEffect(() => SplashScreen.hide(), []);
  return (
    <I18nextProvider i18n={words()}>
      <StatusBar barStyle="auto" />
      <KeyboardProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </KeyboardProvider>
    </I18nextProvider>
  );
}
