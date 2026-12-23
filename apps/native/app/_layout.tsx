import "@/global.css";
import { createI18n, I18nextProvider } from "@novogent/i18n";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { loadIntl } from "@/lib/intl";
import { deviceLanguage } from "@/lib/language";

void SplashScreen.preventAutoHideAsync();

type Words = Awaited<ReturnType<typeof createI18n>>;

export default function Layout() {
  const [words, setWords] = useState<Words>();
  useEffect(() => {
    const language = deviceLanguage();
    void loadIntl(language)
      .then(() => createI18n(language))
      .then(setWords);
  }, []);
  useEffect(() => {
    if (words) SplashScreen.hide();
  }, [words]);

  // The splash screen covers the app until its words are loaded.
  if (!words) return null;
  return (
    <I18nextProvider i18n={words}>
      <KeyboardProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </KeyboardProvider>
    </I18nextProvider>
  );
}
