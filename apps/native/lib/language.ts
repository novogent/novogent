import { pickLanguage } from "@novogent/i18n";
import { getLocales } from "expo-localization";

/** The phone's own languages, the first one Novogent speaks. */
export const deviceLanguage = () => pickLanguage(getLocales().map((locale) => locale.languageTag));
