import { createI18n } from "@novogent/i18n";

import { loadIntl } from "@/lib/intl";
import { deviceLanguage } from "@/lib/language";

type Words = Awaited<ReturnType<typeof createI18n>>;

let loaded: Words | undefined;

/** Loads the interface's words in the phone's language; `index.ts` waits for it before any screen. */
export async function loadWords(): Promise<void> {
  const language = deviceLanguage();
  await loadIntl(language);
  loaded = await createI18n(language);
}

export function words(): Words {
  if (!loaded) throw new Error("A screen was drawn before the words were loaded.");
  return loaded;
}
