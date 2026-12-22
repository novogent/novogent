/** A catalog's keys with any words in them. */
export type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };

/**
 * A translated language's words. No key is typed: one that English dropped or that is not translated
 * yet is settled by the next `pnpm i18n` batch, not by every change to an English text.
 */
export interface Translated {
  readonly [key: string]: string | Translated;
}
