import {
  languages,
  loadEnglish,
  loadFixedT,
  pickLanguage,
  type en,
  type Language,
} from "@novogent/i18n";

/** Dotted paths to the leaves of a catalog group. */
type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
/** Plural forms collapse into the key i18next is called with. */
type Plural<K extends string> = K extends `${infer Base}_${"one" | "other"}` ? Base : K;

/** A key of the `desktop` group, the shell's own words. */
export type DesktopKey = Plural<Leaves<(typeof en)["desktop"]>>;

export type Translate = (key: DesktopKey, values?: Record<string, string | number>) => string;

export interface Strings {
  language: Language;
  t: Translate;
  /** The address page's words in this language: its group of the catalog and what it borrows. */
  setupStrings(): Record<string, string>;
  /** The same for the window about Bots on this computer. */
  computerStrings(): Record<string, string>;
  /** The same for the menu bar's panel. */
  trayStrings(): Record<string, string>;
  /** The same for the page of "Show the screen". */
  screenStrings(): Record<string, string>;
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (languages as readonly string[]).includes(value);
}

/**
 * The shell's words in one language, from the same catalogs the web app reads
 * (`packages/i18n`), so menus and the tray speak the person's language.
 */
export async function createStrings(language: Language): Promise<Strings> {
  const [english, { t: fixed }] = await Promise.all([loadEnglish(), loadFixedT(language)]);
  // Key by key, so a text the language lacks arrives in English.
  const group = <G extends "setup" | "work" | "screen">(name: G) => {
    const keys = Object.keys(english.desktop[name]) as (keyof (typeof en)["desktop"][G] & string)[];
    return Object.fromEntries(
      keys.map((key) => [key, fixed(`desktop.${name}.${key}` as `desktop.${DesktopKey}`)]),
    );
  };
  return {
    language,
    t: (key, values) => fixed(`desktop.${key}`, values ?? {}),
    // The page this leads to says the same words.
    setupStrings: () => ({
      ...group("setup"),
      workspaces: fixed("shell.companies.title"),
      createHere: fixed("settings.workspaces.create"),
      createHereIntro: fixed("settings.workspaces.hint"),
    }),
    computerStrings: () => group("work"),
    screenStrings: () => group("screen"),
    trayStrings: () => ({
      open: fixed("desktop.tray.open"),
      computer: fixed("desktop.tray.computer"),
      stop: fixed("desktop.work.stop"),
      unlock: fixed("desktop.lock.unlock"),
      quit: fixed("desktop.menu.quit"),
    }),
  };
}

/** The language the shell starts in: the person's choice in Novogent, else the system's. */
export function startLanguage(stored: Language | undefined, system: readonly string[]): Language {
  return stored ?? pickLanguage(system);
}
