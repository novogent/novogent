import { openBrowserAsync } from "expo-web-browser";
import { Linking } from "react-native";

import { go, type Path } from "./go";

/**
 * Opens an address a person pressed: a page of this workspace in the app, a web page in the phone's
 * own browser sheet, and a call or a letter in the app the phone has for it. Any other kind of
 * address, which a Bot's text could hold, opens nothing.
 */
export async function openLink(address: string, origin: string): Promise<boolean> {
  let url: URL;
  try {
    url = new URL(address, origin);
  } catch {
    return false;
  }
  if (url.origin === origin && !url.pathname.startsWith("/api/")) {
    go(`${url.pathname}${url.search}` as Path);
    return true;
  }
  if (url.protocol === "https:" || url.protocol === "http:") {
    await openBrowserAsync(url.href);
    return true;
  }
  if (url.protocol === "mailto:" || url.protocol === "tel:") {
    await Linking.openURL(url.href);
    return true;
  }
  return false;
}
