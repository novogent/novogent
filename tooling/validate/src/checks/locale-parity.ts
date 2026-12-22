import { join } from "node:path";

import {
  LOCALES_DIR,
  REFERENCE_LOCALE,
  REQUIRED_LOCALES,
  groupFiles,
  indexGroups,
  interpolations,
  isPluralKey,
  localeDir,
  readLocale,
  sourceFor,
  type Catalog,
  type CatalogSource,
} from "../i18n-catalog";
import { parseFile } from "../parser";
import type { CheckDefinition, Violation } from "../types";

/**
 * Check: Locale parity
 *
 * AGENTS.md "No literal UI text": every change writes its texts in English and Turkish, so those
 * two directories under `packages/i18n/src/locales/` hold the same keys. A key present in one of
 * them only renders its key path for everyone using the other. Any other directory is a language
 * translated in batches (`pnpm i18n`): it may lack keys, which show in English, and may still hold
 * ones English dropped.
 * The `{{name}}` variables of a key must match in every language: a translation that drops one loses
 * the value. A translated language may name one once where English repeats it, say the `count` of a
 * plural form in words, and take a form's variables from English's `_other`.
 * A key is one text or the plural forms of one, never both.
 * Each language's `index.ts` must join every group file of its directory, or `catalog.ts` load the
 * file on its own (`import("./locales/en/avatar")`), because a group file neither of them names
 * passes the static checks but never reaches the app.
 *
 * Any locale file in the run triggers the whole comparison, so an edit to either side is caught
 * in a one-file or staged run; with several locale files in the run only the first reports, so a
 * mismatch is reported once.
 */

const CHECK_ID = "locale-parity";

const LOCALE_FILE = /^packages\/i18n\/src\/locales\/[^/]+\/[^/]+\.ts$/;
/** Loads each language's catalog, and the groups only some screens read. */
const LOADER = "packages/i18n/src/catalog.ts";

const locales = (source: CatalogSource): string[] =>
  [...new Set([...REQUIRED_LOCALES, ...source.dirs(LOCALES_DIR)])].sort();

export const localeParity: CheckDefinition = {
  id: CHECK_ID,
  name: "Locale parity",
  severity: "error",
  fileFilter: (relativePath) => LOCALE_FILE.test(relativePath),

  check: (ctx): Violation[] => {
    const firstInRun = ctx.runFiles.filter((file) => LOCALE_FILE.test(file)).sort()[0];
    if (firstInRun !== undefined && firstInRun !== ctx.relativePath) return [];

    const violations: Violation[] = [];
    const report = (file: string, line: number, message: string, suggestion?: string) =>
      violations.push({
        checkId: CHECK_ID,
        severity: "error",
        file,
        line,
        column: 1,
        message,
        ...(suggestion ? { suggestion } : {}),
      });

    const current = { file: ctx.relativePath, sourceFile: ctx.sourceFile };
    // A staged run judges the commit: other contributors' unfinished catalog files stay out of it.
    const source = sourceFor(ctx.repoRoot, ctx.mode);
    const catalogs: Catalog[] = [];
    const loader = source.read(LOADER) ?? "";
    const loadedAlone = (file: string) =>
      loader.includes(`import("./${file.slice("packages/i18n/src/".length, -".ts".length)}")`);
    for (const locale of locales(source)) {
      const dir = localeDir(locale);
      const catalog = readLocale(ctx.repoRoot, locale, current, source);
      if (!catalog) {
        report(dir, 1, `Locale ${locale} has no catalog files in ${dir}.`);
        continue;
      }
      if (catalog.error || !catalog.complete) {
        report(
          dir,
          1,
          `${dir} cannot be read statically (${catalog.error ?? "a spread, computed key or non-literal value"}).`,
          "Write each group file as one exported object literal of string values.",
        );
        continue;
      }
      catalogs.push(catalog);

      const indexFile = `${dir}/index.ts`;
      const indexText = indexFile === ctx.relativePath ? null : source.read(indexFile);
      const index =
        indexFile === ctx.relativePath
          ? ctx.sourceFile
          : indexText !== null
            ? parseFile(join(ctx.repoRoot, indexFile), indexText)
            : null;
      const joined = index ? indexGroups(index) : null;
      if (!joined) {
        report(indexFile, 1, `${indexFile} does not export the joined ${locale} catalog.`);
        continue;
      }
      const groups = [...catalog.groups.entries()].filter(([key]) => !key.includes("."));
      for (const [group, where] of groups) {
        if (joined.includes(group) || loadedAlone(where.file)) continue;
        report(
          where.file,
          where.line,
          `Group "${group}" (${where.file}) is not joined in ${indexFile}, so the app never sees it.`,
          `Import ${group} in ${indexFile} and add it to the exported object.`,
        );
      }
      const files = new Set(groupFiles(ctx.repoRoot, locale, source));
      for (const name of joined) {
        if (groups.some(([group]) => group === name)) continue;
        report(
          indexFile,
          1,
          `${indexFile} joins "${name}", which no group file in ${dir} defines (${files.size} files).`,
        );
      }
    }

    const written = catalogs.filter(({ file }) =>
      REQUIRED_LOCALES.some((locale) => file === localeDir(locale)),
    );
    const allKeys = new Set(written.flatMap((catalog) => [...catalog.entries.keys()]));
    for (const catalog of written) {
      for (const key of [...allKeys].sort()) {
        if (catalog.entries.has(key)) continue;
        const holders = written
          .filter((other) => other.entries.has(key))
          .map((other) => other.entries.get(key)?.file ?? other.file);
        const parent = catalog.groups.get(key.split(".").slice(0, -1).join("."));
        report(
          parent?.file ?? catalog.file,
          parent?.line ?? 1,
          `Key "${key}" is missing from ${catalog.file} (present in ${holders.join(", ")}).`,
          `Add "${key}" to ${catalog.file}, or remove it from ${holders.join(", ")}.`,
        );
      }
    }

    for (const catalog of written) {
      for (const [key, entry] of catalog.entries) {
        if (!catalog.entries.has(`${key}_other`)) continue;
        report(
          entry.file,
          entry.line,
          `"${key}" is both a text and the counted text "${key}_other"; a translation can hold only one.`,
          "Give one of them a key of its own.",
        );
      }
    }

    const reference = catalogs.find((catalog) => catalog.file === localeDir(REFERENCE_LOCALE));
    const others = catalogs.filter((catalog) => catalog !== reference);
    if (reference) {
      for (const [key, entry] of reference.entries) {
        if (entry.value === null) continue;
        const expected = interpolations(entry.value).join(", ");
        for (const other of others) {
          const translated = other.entries.get(key);
          if (!translated || translated.value === null) continue;
          const inBatches = !written.includes(other);
          const names = interpolations(translated.value);
          const actual = names.join(", ");
          if (actual === expected) continue;
          if (inBatches) {
            const plural = isPluralKey(key);
            const other = plural && reference.entries.get(key.replace(/_[a-z]+$/, "_other"))?.value;
            const used = (value: string) =>
              [...new Set(interpolations(value))]
                .filter((name) => !(plural && name === "count"))
                .join(", ");
            const own = used(translated.value);
            if (own === used(entry.value) || (other && own === used(other))) continue;
          }
          report(
            translated.file,
            translated.line,
            `"${key}" uses {{${actual || "none"}}} in ${translated.file} but {{${expected || "none"}}} in ${entry.file}.`,
            inBatches
              ? "Run pnpm i18n prune: the text shows in English until it is translated again."
              : "Use the same interpolation variables in every language.",
          );
        }
      }
    }
    return violations;
  },
};
