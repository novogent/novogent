import { FONTS } from "@novogent/ui-native/fonts";
import { loadAsync } from "expo-font";

/** Loads the app's type before any screen, so no word is drawn twice. */
export const loadFonts = (): Promise<void> => loadAsync(FONTS);
