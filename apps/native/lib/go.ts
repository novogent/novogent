import { type Href, router } from "expo-router";

/**
 * The web's address of a page, which is the phone's too: `app/` holds the same paths, so a link from
 * a Bot, a notification or shared code opens the page it names.
 */
export type Path = `/${string}`;

const asHref = (path: Path) => path as Href;

/** Opens a page over the one that is open. */
export const go = (path: Path) => router.push(asHref(path));
/** Opens a page in the place of the one that is open. */
export const swap = (path: Path) => router.replace(asHref(path));
/** Goes to a page that is already below, or opens it. */
export const backTo = (path: Path) => router.navigate(asHref(path));
/** Leaves this page for one below it, or puts that one in its place. */
export const leaveFor = (path: Path) => router.dismissTo(asHref(path));
/** Back where the person came from, or to `home` when a link opened the page. */
export const back = (home: Path = "/") => {
  if (router.canGoBack()) router.back();
  else swap(home);
};
