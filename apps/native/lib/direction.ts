import { directionOf, type Language } from "@novogent/i18n";
import { reloadAppAsync } from "expo";
import { I18nManager } from "react-native";

/**
 * Turns the layout to the side the language is read from. React Native reads the side once, as it
 * starts, so a change starts the app's code again; `false` says that this is happening.
 */
export async function setDirection(language: Language): Promise<boolean> {
  const rtl = directionOf(language) === "rtl";
  if (I18nManager.isRTL === rtl) return true;
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  await reloadAppAsync();
  return false;
}
