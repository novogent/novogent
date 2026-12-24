import {
  type AppearanceState,
  deviceZone,
  parseLanguage,
  parseTheme,
  setReaderZone,
} from "@novogent/core";
import { useSynced } from "@novogent/core/queries";
import { changeLanguage, type Language, languages, useTranslation } from "@novogent/i18n";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Uniwind, useUniwind } from "uniwind";

import { loadIntl } from "@/lib/intl";
import { words } from "@/lib/words";

/** Speaks another language from now on; which way the page is written follows at the next start. */
export async function speak(language: Language): Promise<void> {
  await loadIntl(language);
  await changeLanguage(words(), language);
}

/**
 * Keeps this phone's theme and language with the person's account. Text size is the phone's own
 * setting, which the app follows.
 */
export function useAccountAppearance({ appearance, loaded, update }: AppearanceState): void {
  const { theme, hasAdaptiveThemes } = useUniwind();
  const { i18n } = useTranslation();
  const here = hasAdaptiveThemes ? "system" : parseTheme(theme);
  useSynced(loaded, appearance.theme, here, {
    apply: (value) => Uniwind.setTheme(value),
    save: (value) => update({ theme: value }),
    adopt: () => false,
  });
  const language = parseLanguage(i18n.language, languages) ?? "en";
  useSynced(loaded, parseLanguage(appearance.language, languages), language, {
    apply: (value) => void speak(value),
    save: (value) => update({ language: value }),
    // The phone's own language is no choice the person made.
    adopt: () => false,
  });
}

/**
 * Puts the app on the clock the person reads by: the zone in their account, else this phone's,
 * looked at again each time the app comes to the front, since a phone travels. The account learns
 * the phone's zone, for what the server does by the person's clock while no app is open.
 */
export function useReaderZone(
  { appearance, loaded, update }: AppearanceState,
  front: boolean,
): void {
  const { timeZone, deviceTimeZone } = appearance;
  // Told once per visit: a zone the server refuses would otherwise be sent without end.
  const told = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (front) setReaderZone(timeZone);
  }, [front, timeZone]);
  useEffect(() => {
    if (!front) told.current = null;
    if (!front || !loaded) return;
    const device = deviceZone();
    if (device === deviceTimeZone || told.current === device) return;
    told.current = device;
    update({ deviceTimeZone: device });
  }, [front, loaded, deviceTimeZone, update]);
}
