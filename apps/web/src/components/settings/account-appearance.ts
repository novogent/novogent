import { parseLanguage, parseTheme, settleChoice, type AppearanceState } from "@novogent/core";
import { languages } from "@novogent/i18n";
import { useEffect, useRef } from "react";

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

/** One choice kept in two places, settled by `settleChoice` whenever the two differ. */
function useSynced<T extends string>(
  loaded: boolean,
  account: T | null,
  device: T,
  how: { apply: (value: T) => void; save: (value: T) => void; adopt?: () => boolean },
): void {
  const latest = useRef(how);
  latest.current = how;
  const visit = useRef(device);
  const agreed = useRef<{ account: T | null; device: T } | null>(null);
  useEffect(() => {
    if (!loaded) return;
    const before = agreed.current;
    agreed.current = { account, device };
    if (account === null) {
      if (latest.current.adopt?.() ?? true) latest.current.save(device);
      return;
    }
    const settled = settleChoice(account, device, before, visit.current);
    if (settled === "save") latest.current.save(device);
    if (settled === "apply") latest.current.apply(account);
  }, [loaded, account, device]);
}
