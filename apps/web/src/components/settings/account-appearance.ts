import { parseLanguage, parseTheme, type AppearanceState } from "@novogent/core";
import { useSynced } from "@novogent/core/queries";
import { languages } from "@novogent/i18n";
import { useTheme } from "@/components/theme-provider";

import { storedLanguage, useLanguage, useTextSize } from "./preferences";

/**
 * Keeps this browser's theme, text size and language with the person's account. The account's
 * choice applies here; a change made here (Settings, the palette) goes to the account; a choice the
 * account lacks is taken from this browser, the language only when it was picked here.
 */
export function useAccountAppearance({ appearance, loaded, update }: AppearanceState): void {
  const { theme, setTheme } = useTheme();
  const [textSize, setTextSize] = useTextSize();
  const [language, setLanguage] = useLanguage();
  useSynced(loaded, appearance.theme, parseTheme(theme), {
    apply: setTheme,
    save: (value) => update({ theme: value }),
  });
  useSynced(loaded, appearance.textSize, textSize, {
    apply: setTextSize,
    save: (value) => update({ textSize: value }),
  });
  useSynced(loaded, parseLanguage(appearance.language, languages), language, {
    apply: setLanguage,
    save: (value) => update({ language: value }),
    adopt: () => storedLanguage() !== null,
  });
}
