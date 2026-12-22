import {
  PREFERENCE_KEYS,
  parseLanguage,
  parseTextSize,
  parseTheme,
  rootFontPercent,
  type TextSize,
} from "@novogent/core";
import {
  changeLanguage,
  directionOf,
  fallbackLanguage,
  languages,
  useTranslation,
  type Language,
} from "@novogent/i18n";
import { useCallback, useEffect, useSyncExternalStore } from "react";

import "./preferences.css";

// The web side of the device preferences (packages/core/src/settings/preferences.ts): this
// browser's storage, applied to <html>. Storage can be missing or refuse (a private window), so
// every read and write is guarded and the defaults hold.

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Not kept past this visit; the choice still applies now.
  }
}

function applyTextSize(size: TextSize): void {
  const root = document.documentElement;
  if (size === "default") {
    root.style.removeProperty("font-size");
    delete root.dataset.textSize;
  } else {
    root.style.fontSize = rootFontPercent(size);
    root.dataset.textSize = size;
  }
}

/**
 * Applies the stored theme and text size before React renders, so the first frame already wears
 * them. next-themes (in __root.tsx) takes the theme over from here.
 */
export function applyStoredAppearance(): void {
  applyTextSize(parseTextSize(read(PREFERENCE_KEYS.textSize)));
  const theme = parseTheme(read(PREFERENCE_KEYS.theme));
  const dark =
    theme === "dark" ||
    (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  root.classList.remove(dark ? "light" : "dark");
  root.classList.add(dark ? "dark" : "light");
  root.style.colorScheme = dark ? "dark" : "light";
}

/** The language this browser chose in Settings, or null to follow the browser's own languages. */
export function storedLanguage(): Language | null {
  return parseLanguage(read(PREFERENCE_KEYS.language), languages);
}

/** Names the page's language and the way it is written, which fonts and layout follow. */
export function showLanguage(language: Language): void {
  const root = document.documentElement;
  root.lang = language;
  root.dir = directionOf(language);
}

const textSizeListeners = new Set<() => void>();
let textSize: TextSize =
  typeof window === "undefined" ? "default" : parseTextSize(read(PREFERENCE_KEYS.textSize));

function setTextSizeNow(next: TextSize): void {
  textSize = next;
  applyTextSize(next);
  for (const listener of textSizeListeners) listener();
}

if (typeof window !== "undefined") {
  // Another tab changed it: follow.
  window.addEventListener("storage", (event) => {
    if (event.key !== PREFERENCE_KEYS.textSize && event.key !== null) return;
    const next = parseTextSize(read(PREFERENCE_KEYS.textSize));
    if (next !== textSize) setTextSizeNow(next);
  });
}

const subscribeTextSize = (listener: () => void) => {
  textSizeListeners.add(listener);
  return () => textSizeListeners.delete(listener);
};

export function useTextSize(): [TextSize, (size: TextSize) => void] {
  const current = useSyncExternalStore(subscribeTextSize, () => textSize);
  const set = useCallback((size: TextSize) => {
    write(PREFERENCE_KEYS.textSize, size === "default" ? null : size);
    setTextSizeNow(size);
  }, []);
  return [current, set];
}

/** The interface language on this device; a choice is kept here and followed by other tabs. */
export function useLanguage(): [Language, (language: Language) => void] {
  const { i18n } = useTranslation();
  const current = parseLanguage(i18n.language, languages) ?? fallbackLanguage;

  const apply = useCallback(
    (language: Language) => {
      // A catalog that fails to download leaves the old language on screen; the stored choice
      // still applies on the next open.
      changeLanguage(i18n, language).then(
        () => showLanguage(language),
        () => undefined,
      );
    },
    [i18n],
  );

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== PREFERENCE_KEYS.language && event.key !== null) return;
      const next = storedLanguage();
      if (next) apply(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [apply]);

  const set = useCallback(
    (language: Language) => {
      write(PREFERENCE_KEYS.language, language);
      apply(language);
    },
    [apply],
  );
  return [current, set];
}
