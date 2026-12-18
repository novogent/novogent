import {
  languages,
  loadFixedT,
  pickLanguage,
  type en,
  type Language,
} from "@novogent/i18n/catalog";

/** Dotted paths to the leaves of a catalog group. */
type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
/** Plural forms and front-end variants collapse into the key i18next is called with. */
type Plural<K extends string> = K extends `${infer Base}_${"one" | "other" | "app"}`
  ? Plural<Base>
  : K;

/** A key of the `installer` group: the words of the installer in every front-end. */
export type InstallerKey = Plural<Leaves<(typeof en)["installer"]>>;

/**
 * Who reads the installer's words: `terminal` for the `novogent` command, `app` for the desktop
 * app, where a person has no terminal, so a string that names a command has an `_app` variant
 * that names the app's own menu item instead (i18next's context, falling back to the shared one).
 */
export type Front = "terminal" | "app";

export type Translate = (key: InstallerKey, values?: Record<string, string | number>) => string;

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (languages as readonly string[]).includes(value);
}

/**
 * The language a run speaks: `--lang`, else `NOVOGENT_LANG`, else the terminal's locale
 * (`LC_ALL`, `LC_MESSAGES`, `LANG`), else English.
 */
export function chooseLanguage(flag: string | undefined, env = process.env): Language {
  if (isLanguage(flag)) return flag;
  if (isLanguage(env.NOVOGENT_LANG)) return env.NOVOGENT_LANG;
  const locales = [env.LC_ALL, env.LC_MESSAGES, env.LANG]
    .filter((value): value is string => Boolean(value) && value !== "C" && value !== "POSIX")
    .map((value) => value.split(".")[0]?.replace("_", "-") ?? "");
  if (locales.length === 0) locales.push(Intl.DateTimeFormat().resolvedOptions().locale);
  return pickLanguage(locales);
}

/** The installer's words in one language, from the same catalogs the apps read (`packages/i18n`). */
export async function createTranslate(
  language: Language,
  front: Front = "terminal",
): Promise<Translate> {
  const { t: fixed } = await loadFixedT(language);
  return front === "app"
    ? (key, values) => fixed(`installer.${key}`, { ...values, context: "app" })
    : (key, values) => fixed(`installer.${key}`, values ?? {});
}
