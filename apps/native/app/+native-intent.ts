import { APP_RETURN } from "@novogent/core";
import { closeSheets } from "@novogent/ui-native/open-sheets";

import { pathOfLink } from "@/lib/links";

/** Turns a link the phone hands to the app into the app's own page. */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | Promise<string> {
  const page = pageOf(path, initial);
  // An open sheet would cover the page. A connection's sign-in returns to the sheet it began in.
  return initial || path.startsWith(APP_RETURN) ? page : closeSheets().then(() => page);
}

function pageOf(link: string, starting: boolean): string {
  try {
    return pathOfLink(link, starting);
  } catch {
    // A link that cannot be read opens the app where it starts.
    return "/";
  }
}
