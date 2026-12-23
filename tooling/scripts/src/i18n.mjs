#!/usr/bin/env node
/**
 * `pnpm i18n`: the translated languages. Every change writes its texts in English and Turkish;
 * the other languages are translated from those in batches with this command, which finds what a
 * language lacks, checks what a translator hands back and writes it to the files.
 *
 * A unit is one group of the catalog (`chat`), one template (`templates/roles/sales`) or the search
 * words of one category of icons (`icons/finance`). Each unit
 * is a file of its own in each language, so translators of different units never touch one file.
 * `packages/i18n/sources/<language>/<unit>.json` keeps a hash of the English each text was
 * translated from, which is how a text whose English changed since is found again.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPOSITORY = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const I18N = "packages/i18n";
const LOCALES = `${I18N}/src/locales`;
const TEMPLATES = "templates";
const ICONS = "icons";
const ICON_CATEGORIES = `${I18N}/src/icon-categories.ts`;
const ICON_WORDS = `${I18N}/src/icon-words`;
const PLURAL = /_(zero|one|two|few|many|other)$/;

const USAGE = `Usage:
  pnpm i18n status [<language>]            what each language, or each unit of one, still lacks
  pnpm i18n check                          refuse a release while a language has a text to translate
  pnpm i18n add <language>...              set up new languages (BCP 47: es, pt-BR, zh-Hans)
  pnpm i18n pending <language> <unit>...   the texts to translate, as JSON
  pnpm i18n write <language> <file.json>   check translations ({ unit: { key: text } }) and store them
  pnpm i18n prune [<language>...]          drop texts English no longer has, or whose variables changed`;

export class I18nError extends Error {}

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/** Every text of a nested catalog, by dotted key. */
export function flat(tree, prefix = "", found = new Map()) {
  for (const [key, value] of Object.entries(tree ?? {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isObject(value)) flat(value, path, found);
    else found.set(path, value);
  }
  return found;
}

function nested(texts) {
  const tree = {};
  for (const [path, text] of texts) {
    const keys = path.split(".");
    const last = keys.pop();
    let at = tree;
    for (const key of keys) at = at[key] ??= {};
    at[last] = text;
  }
  return tree;
}

/** The texts with a key's plural forms joined into one entry: `days` is `{ one, other }`. */
export function entriesOf(texts) {
  const entries = new Map();
  for (const [key, text] of texts) {
    const form = PLURAL.exec(key)?.[1];
    const base = form && key.slice(0, -form.length - 1);
    if (!base || !texts.has(`${base}_other`)) entries.set(key, text);
    else entries.set(base, { ...entries.get(base), [form]: text });
  }
  return entries;
}

const formsOf = (language) => new Intl.PluralRules(language).resolvedOptions().pluralCategories;

const hashOf = (entry) =>
  createHash("sha256").update(JSON.stringify(entry)).digest("hex").slice(0, 8);

const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1] ?? match[0]);
/** The variables with their formats: `count, number`. */
const variables = (text) => [...new Set(all(text, /\{\{\s*([^}]+?)\s*\}\}/g))].sort();
const code = (text) => all(text, /`[^`]+`|<\/?\w+\/?>/g).sort();

/**
 * Whether a text English writes one way for every number may take plural forms in a language that
 * needs them: i18next looks for the form of its `count` before the plain key.
 */
const mayInflect = (entry) => typeof entry === "string" && /\{\{\s*count\b/.test(entry);

/** What is wrong with `value` as `language`'s text for the English `entry`; empty when nothing is. */
export function problemsOf(entry, value, language) {
  const plural = isObject(value);
  if (plural !== isObject(entry) && !(plural && mayInflect(entry)))
    return [plural ? "is one text" : "needs its plural forms"];
  const problems = [];
  if (plural) {
    const wanted = formsOf(language);
    const given = Object.keys(value);
    const wrong = [
      ...wanted.filter((form) => !given.includes(form)),
      ...given.filter((form) => !wanted.includes(form)),
    ];
    if (wrong.length > 0) problems.push(`takes the forms ${wanted.join(", ")}`);
  }
  const model = isObject(entry) ? entry.other : entry;
  for (const [form, text] of Object.entries(plural ? value : { text: value })) {
    if (typeof text !== "string" || text.trim() === "") {
      problems.push("is empty");
      continue;
    }
    // "One day" and an Arabic dual say the number in words, so a plural form may leave it out.
    const kept = (names) => names.filter((name) => !(plural && /^count\b/.test(name))).join(", ");
    const like = [model, ...(isObject(entry) && entry[form] ? [entry[form]] : [])];
    if (!like.some((each) => kept(variables(text)) === kept(variables(each))))
      problems.push(`has the variables {${variables(text)}}, English {${variables(model)}}`);
    if (code(text).join() !== code(model).join())
      problems.push("changes a tag or a text in backticks");
    if (/^\s/.test(text) !== /^\s/.test(model) || /\s$/.test(text) !== /\s$/.test(model))
      problems.push("changes the space at an end");
  }
  return [...new Set(problems)];
}

const constantOf = (language) => language.replace("-", "");
const camel = (file) => file.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());

/** The translated languages and their files under `root`. */
export function workspaceAt(root = REPOSITORY) {
  const at = (path) => join(root, path);
  const text = (path) => (existsSync(at(path)) ? readFileSync(at(path), "utf8") : null);
  const json = (path) => JSON.parse(text(path) ?? "{}");
  const save = (path, content) => {
    mkdirSync(dirname(at(path)), { recursive: true });
    writeFileSync(at(path), content);
  };

  const registry = `${I18N}/src/languages.ts`;
  const listed = (name) =>
    all(
      new RegExp(`${name} = \\[([^\\]]*)\\]`).exec(text(registry) ?? "")?.[1] ?? "",
      /"([^"]+)"/g,
    );
  const languages = () => listed("languages");
  const sources = listed("sourceLanguages");
  const translated = () => languages().filter((language) => !sources.includes(language));

  const units = () => [
    ...readdirSync(at(`${LOCALES}/en`))
      .filter((name) => name.endsWith(".ts") && name !== "index.ts")
      .map((name) => name.slice(0, -3)),
    ...["companies", "roles", "views"].flatMap((kind) =>
      existsSync(at(`${TEMPLATES}/${kind}`))
        ? readdirSync(at(`${TEMPLATES}/${kind}`))
            .map((id) => `${TEMPLATES}/${kind}/${id}`)
            .filter((unit) => existsSync(at(`${unit}/locales/en.json`)))
        : [],
    ),
    ...all(text(ICON_CATEGORIES) ?? "", /^    id: "([\w-]+)",$/gm).map((id) => `${ICONS}/${id}`),
  ];
  const isTemplate = (unit) => unit.startsWith(`${TEMPLATES}/`);
  const isIcons = (unit) => unit.startsWith(`${ICONS}/`);
  const nameOf = (unit) => (isIcons(unit) ? unit.slice(ICONS.length + 1) : unit);
  const fileOf = (language, unit) => {
    if (isTemplate(unit)) return `${unit}/locales/${language}.json`;
    return `${isIcons(unit) ? ICON_WORDS : LOCALES}/${language}/${nameOf(unit)}.ts`;
  };
  const ledgerOf = (language, unit) => `${I18N}/sources/${language}/${unit}.json`;

  /** A category's name and words, which English and Turkish keep side by side in one file. */
  async function iconTexts(language, unit) {
    const url = pathToFileURL(at(ICON_CATEGORIES)).href;
    const { iconCategories } = await import(`${url}?${hashOf(text(ICON_CATEGORIES))}`);
    const { name, icons } = iconCategories.find(({ id }) => id === nameOf(unit));
    const words = Object.entries(icons).map(([icon, each]) => [icon, each[language]]);
    return flat({ name: name[language], icons: Object.fromEntries(words) });
  }

  async function textsOf(language, unit) {
    if (isIcons(unit) && sources.includes(language)) return iconTexts(language, unit);
    const file = fileOf(language, unit);
    const content = text(file);
    if (content === null) return new Map();
    if (isTemplate(unit)) return flat(JSON.parse(content));
    // The hash keeps Node from answering a file it read before with its old words.
    const module = await import(`${pathToFileURL(at(file)).href}?${hashOf(content)}`);
    return flat(module[camel(nameOf(unit))]);
  }

  /** What a unit holds in English and in `language`, entry by entry. */
  async function compare(language, unit) {
    const texts = await textsOf(language, unit);
    const english = entriesOf(await textsOf("en", unit));
    const ledger = json(ledgerOf(language, unit));
    const own = new Map();
    for (const [key, entry] of english) {
      if (!isObject(entry)) {
        if (texts.has(key)) own.set(key, texts.get(key));
        if (texts.has(key) || !mayInflect(entry)) continue;
      }
      const forms = formsOf(language).filter((form) => texts.has(`${key}_${form}`));
      if (forms.length > 0)
        own.set(key, Object.fromEntries(forms.map((form) => [form, texts.get(`${key}_${form}`)])));
    }
    const missing = [...english.keys()].filter((key) => !own.has(key));
    const changed = [...own.keys()].filter(
      (key) =>
        ledger[key] !== hashOf(english.get(key)) ||
        problemsOf(english.get(key), own.get(key), language).length > 0,
    );
    return { english, own, ledger, missing, changed };
  }

  function writeUnit(language, unit, english, own, ledger) {
    const texts = [...english.keys()]
      .filter((key) => own.has(key))
      .flatMap((key) => {
        const value = own.get(key);
        return isObject(value)
          ? Object.entries(value).map(([form, words]) => [`${key}_${form}`, words])
          : [[key, value]];
      });
    const tree = JSON.stringify(nested(texts), null, 2);
    const file = fileOf(language, unit);
    save(
      file,
      isTemplate(unit)
        ? `${tree}\n`
        : `import type { Translated } from "../../translation";\n\nexport const ${camel(nameOf(unit))}: Translated = ${tree};\n`,
    );
    const kept = [...english.keys()].filter((key) => own.has(key) && ledger[key]);
    const ledgerFile = ledgerOf(language, unit);
    save(
      ledgerFile,
      `${JSON.stringify(Object.fromEntries(kept.map((key) => [key, ledger[key]])), null, 2)}\n`,
    );
    return [file, ledgerFile];
  }

  /** Joins a language's groups as English joins its own; the avatar's words load on their own. */
  function writeIndex(language) {
    const joined = all(text(`${LOCALES}/en/index.ts`) ?? "", /from "\.\/([\w-]+)"/g).filter(
      (unit) => existsSync(at(fileOf(language, unit))),
    );
    const file = `${LOCALES}/${language}/index.ts`;
    save(
      file,
      `${joined.map((unit) => `import { ${camel(unit)} } from "./${unit}";`).join("\n")}\n\nexport const ${constantOf(language)} = {\n${joined.map((unit) => `  ${camel(unit)},`).join("\n")}\n};\n`,
    );
    return file;
  }

  /** Joins the icon words of a language under their category ids. */
  function writeIconIndex(language) {
    const joined = units()
      .filter((unit) => isIcons(unit) && existsSync(at(fileOf(language, unit))))
      .map(nameOf);
    const file = `${ICON_WORDS}/${language}/index.ts`;
    save(
      file,
      `import type { Translated } from "../../translation";\n\n${joined.map((id) => `import { ${camel(id)} } from "./${id}";`).join("\n")}\n\nexport const iconWords: Record<string, Translated> = {\n${joined.map((id) => `  "${id}": ${camel(id)},`).join("\n")}\n};\n`,
    );
    return file;
  }

  async function totalOf(language) {
    const total = { missing: 0, changed: 0 };
    for (const unit of units()) {
      const { missing, changed } = await compare(language, unit);
      total.missing += missing.length;
      total.changed += changed.length;
    }
    return total;
  }

  const mustTranslate = (language) => {
    if (!translated().includes(language))
      throw new I18nError(
        `${language} is not a translated language (${translated().join(", ") || "there is none yet"}); set one up with pnpm i18n add`,
      );
  };
  const mustKnow = (wanted) => {
    const known = units();
    for (const unit of wanted)
      if (!known.includes(unit)) throw new I18nError(`there is no unit ${unit}`);
  };

  return {
    root,
    translated,
    units,

    async status(language) {
      mustTranslate(language);
      return Promise.all(
        units().map(async (unit) => {
          const { english, missing, changed } = await compare(language, unit);
          const pending = new Set([...missing, ...changed]);
          const characters = [...pending]
            .map((key) => english.get(key))
            .flatMap((entry) => (isObject(entry) ? Object.values(entry) : [entry]))
            .reduce((sum, words) => sum + words.length, 0);
          return {
            unit,
            texts: english.size,
            missing: missing.length,
            changed: changed.length,
            characters,
          };
        }),
      );
    },

    /** How many texts each language that is not complete still has to translate. */
    async incomplete() {
      const found = [];
      for (const language of translated()) {
        const { missing, changed } = await totalOf(language);
        if (missing + changed > 0) found.push({ language, missing, changed });
      }
      return found;
    },

    /** The texts of `wanted` that `language` lacks or translated from an older English. */
    async pending(language, wanted) {
      mustTranslate(language);
      mustKnow(wanted);
      const found = {};
      for (const unit of wanted) {
        const { english, own, missing, changed } = await compare(language, unit);
        const turkish = entriesOf(await textsOf("tr", unit));
        const wants = new Set([...missing, ...changed]);
        found[unit] = Object.fromEntries(
          [...english]
            .filter(([key]) => wants.has(key))
            .map(([key, en]) => [
              key,
              {
                en,
                tr: turkish.get(key),
                ...(isObject(en) ? { forms: formsOf(language) } : {}),
                ...(mayInflect(en) ? { formsIfNeeded: formsOf(language) } : {}),
                ...(own.has(key) ? { was: own.get(key) } : {}),
              },
            ]),
        );
      }
      return found;
    },

    /** Stores a translator's texts, all of them or, with one refused, none. */
    async write(language, given) {
      mustTranslate(language);
      if (!existsSync(at(`${I18N}/glossary/${language}.md`)))
        throw new I18nError(
          `write ${I18N}/glossary/${language}.md first: its terms and form of address hold for every unit`,
        );
      if (!isObject(given) || !Object.values(given).every(isObject))
        throw new I18nError("the file holds { unit: { key: text } }");
      mustKnow(Object.keys(given));
      const problems = [];
      const stored = [];
      for (const [unit, translations] of Object.entries(given)) {
        const { english, own, ledger } = await compare(language, unit);
        for (const [key, value] of Object.entries(translations)) {
          const entry = english.get(key);
          const wrong =
            entry === undefined ? ["is no text of English"] : problemsOf(entry, value, language);
          problems.push(...wrong.map((problem) => `${unit}: ${key} ${problem}`));
          own.set(key, value);
          if (entry !== undefined) ledger[key] = hashOf(entry);
        }
        stored.push({ unit, english, own, ledger });
      }
      if (problems.length > 0)
        throw new I18nError(`nothing was written:\n  ${problems.join("\n  ")}`);
      const files = stored.flatMap(({ unit, english, own, ledger }) =>
        writeUnit(language, unit, english, own, ledger),
      );
      if (stored.some(({ unit }) => isIcons(unit))) files.push(writeIconIndex(language));
      return [...files, writeIndex(language)];
    },

    /** Drops what no longer fits its English; the text shows in English until it is translated. */
    async prune(chosen = translated()) {
      const files = [];
      for (const language of chosen) {
        mustTranslate(language);
        for (const unit of units()) {
          const { english, own, ledger } = await compare(language, unit);
          const before = await textsOf(language, unit);
          for (const [key, value] of own)
            if (problemsOf(english.get(key), value, language).length > 0) own.delete(key);
          const after = [...own.values()].reduce(
            (sum, value) => sum + (isObject(value) ? Object.keys(value).length : 1),
            0,
          );
          if (after !== before.size) files.push(...writeUnit(language, unit, english, own, ledger));
        }
      }
      return files;
    },

    /** Registers `wanted` and gives each an empty catalog, so every text starts in English. */
    add(wanted) {
      for (const language of wanted) {
        if (
          Intl.getCanonicalLocales(language)[0] !== language ||
          !/^[a-z]{2,3}(-[A-Z][a-z]{3}|-[A-Z]{2})?$/.test(language)
        )
          throw new I18nError(`${language} is not a language code such as es, pt-BR or zh-Hans`);
        if (Intl.PluralRules.supportedLocalesOf(language).length === 0)
          throw new I18nError(`this Node has no plural rules for ${language}`);
        if (languages().includes(language)) throw new I18nError(`${language} is there already`);
      }
      const files = [registry, `${I18N}/src/catalog.ts`];
      const replaced = (file, pattern, by) => {
        const before = text(file);
        const after = before.replace(pattern, by);
        if (after === before)
          throw new I18nError(`${file} no longer has the shape this command edits`);
        save(file, after);
      };
      const lines = (path, name) =>
        wanted
          .map(
            (language) =>
              `  "${language}": () => import("./locales/${language}${path}").then((module) => module.${name ?? constantOf(language)}),\n`,
          )
          .join("");
      const list = [...languages(), ...wanted].map((language) => `"${language}"`).join(", ");
      replaced(registry, /languages = \[[^\]]*\]/, () => `languages = [${list}]`);
      replaced(
        files[1],
        /(const catalogs[^{]*\{[\s\S]*?)(\n\};)/,
        (_, head, end) => `${head}\n${lines("").trimEnd()}${end}`,
      );
      replaced(
        files[1],
        /(const avatarWords[^{]*\{[\s\S]*?)(\n\};)/,
        (_, head, end) => `${head}\n${lines("/avatar", "avatar").trimEnd()}${end}`,
      );
      if (text(ICON_CATEGORIES) !== null) {
        files.push(ICON_CATEGORIES);
        const loaders = wanted.map(
          (language) =>
            `  "${language}": () => import("./icon-words/${language}").then((module) => module.iconWords),\n`,
        );
        replaced(
          ICON_CATEGORIES,
          /(const iconWords[^{]*\{[\s\S]*?)\n?\};/,
          (_, head) => `${head}\n${loaders.join("")}};`,
        );
      }
      for (const language of wanted) {
        for (const unit of units().filter((each) => !isTemplate(each)))
          files.push(...writeUnit(language, unit, new Map(), new Map(), {}));
        files.push(writeIndex(language));
        if (text(ICON_CATEGORIES) !== null) files.push(writeIconIndex(language));
      }
      return files;
    },
  };
}

function format(root, files) {
  const oxfmt = join(root, "node_modules/.bin/oxfmt");
  const run = spawnSync(oxfmt, [...new Set(files)], { cwd: root, encoding: "utf8" });
  if (run.status !== 0) throw new I18nError(`oxfmt failed: ${run.stderr || run.stdout}`);
}

async function main([command, ...rest]) {
  const workspace = workspaceAt();
  const done = (files) => {
    if (files.length > 0) format(workspace.root, files);
    console.log(`${new Set(files).size} files written`);
  };
  switch (command) {
    case "status": {
      const [language] = rest;
      const chosen = language ? [language] : workspace.translated();
      if (chosen.length === 0) console.log("No translated language yet: pnpm i18n add <language>");
      for (const each of chosen) {
        const units = await workspace.status(each);
        const sum = (name) => units.reduce((total, unit) => total + unit[name], 0);
        console.log(
          `${each}: ${sum("texts")} texts, ${sum("missing")} missing, ${sum("changed")} to translate again`,
        );
        if (language)
          for (const { unit, missing, changed, characters } of units)
            if (missing + changed > 0)
              console.log(`  ${unit}: ${missing + changed} texts, ${characters} characters`);
      }
      return;
    }
    case "check": {
      const lacking = await workspace.incomplete();
      if (lacking.length > 0)
        throw new I18nError(
          `${lacking.length} languages are not complete; translate them before a release:\n${lacking
            .map(
              ({ language, missing, changed }) =>
                `  ${language}: ${missing} missing, ${changed} to translate again`,
            )
            .join("\n")}`,
        );
      console.log(`every text is translated in ${workspace.translated().length} languages`);
      return;
    }
    case "add":
      if (rest.length === 0) throw new I18nError(USAGE);
      return done(workspace.add(rest));
    case "pending": {
      const [language, ...units] = rest;
      if (!language || units.length === 0) throw new I18nError(USAGE);
      console.log(JSON.stringify(await workspace.pending(language, units), null, 2));
      return;
    }
    case "write": {
      const [language, file] = rest;
      if (!language || !file) throw new I18nError(USAGE);
      return done(await workspace.write(language, JSON.parse(readFileSync(file, "utf8"))));
    }
    case "prune":
      return done(await workspace.prune(rest.length > 0 ? rest : undefined));
    default:
      throw new I18nError(USAGE);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    if (!(error instanceof I18nError) && !(error instanceof SyntaxError)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  });
}
