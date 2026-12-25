import { defaultHome } from "@novogent/installer";

// A development run (`pnpm dev`) is its own app beside an installed one: its own name, data folder,
// quick chat shortcut and installation on this computer, so it never takes over the installed app
// or updates the installed company with a development package.

/** The app's name: "Novogent Dev" for a development run, beside an installed "Novogent". */
export const appName = (packaged: boolean): string => (packaged ? "Novogent" : "Novogent Dev");

/** The global shortcut that opens quick chat; a development run never holds the installed app's. */
export const quickChatShortcut = (packaged: boolean): string =>
  packaged ? "CommandOrControl+Shift+Space" : "CommandOrControl+Alt+Shift+Space";

/** The global shortcut that shows the main Bot a part of the screen, with the same difference. */
export const showScreenShortcut = (packaged: boolean): string =>
  packaged ? "CommandOrControl+Shift+2" : "CommandOrControl+Alt+Shift+2";

/**
 * The installation this app manages on its computer: a development run's sits beside the installed
 * one (`~/.novogent-dev`), and `NOVOGENT_HOME` names another for either.
 */
export function localHome(packaged: boolean, env: NodeJS.ProcessEnv = process.env): string {
  const home = defaultHome(env);
  return packaged || env.NOVOGENT_HOME ? home : `${home}-dev`;
}
