import { pathOfLink } from "@/lib/links";

/** Turns a link the phone hands to the app into the app's own page. */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  try {
    return pathOfLink(path, initial);
  } catch {
    // A link that cannot be read opens the app where it starts.
    return "/";
  }
}
