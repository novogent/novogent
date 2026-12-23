import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { problemsOf, workspaceAt } from "../src/i18n.mjs";

const LOCALES = "packages/i18n/src/locales";

/** A repository with one catalog group and one template, and Russian set up in it. */
function repository(t) {
  const root = mkdtempSync(join(tmpdir(), "novogent-i18n-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const save = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  save(
    "packages/i18n/src/languages.ts",
    'export const languages = ["tr", "en"] as const;\nexport const sourceLanguages = ["en", "tr"] as const;\n',
  );
  save(
    "packages/i18n/src/catalog.ts",
    'const catalogs: Loaders = {\n  en: () => import("./locales/en"),\n};\n\nconst avatarWords: Loaders = {\n  en: () => import("./locales/en/avatar"),\n};\n',
  );
  const chat = (days) =>
    `export const chat = { send: "Send {{name}}", done: "{{count}} done", nested: { days_one: "{{count}} day", days_other: "${days}" } };\n`;
  for (const language of ["en", "tr"]) {
    save(`${LOCALES}/${language}/chat.ts`, chat("{{count}} days"));
    save(`${LOCALES}/${language}/index.ts`, 'import { chat } from "./chat";\n');
    save(`templates/roles/sales/locales/${language}.json`, '{ "title": "Sales" }\n');
  }
  save("packages/i18n/glossary/ru.md", "# Russian\n");
  const workspace = workspaceAt(root);
  workspace.add(["ru"]);
  return { root, workspace, changeDays: (days) => save(`${LOCALES}/en/chat.ts`, chat(days)) };
}

const days = {
  one: "{{count}} день",
  few: "{{count}} дня",
  many: "{{count}} дней",
  other: "{{count}} дня",
};

test("a text is pending until it is written, and again once its English changes", async (t) => {
  const { root, workspace, changeDays } = repository(t);
  assert.deepEqual(workspace.translated(), ["ru"]);
  assert.match(
    readFileSync(join(root, "packages/i18n/src/catalog.ts"), "utf8"),
    /"ru": \(\) => import\("\.\/locales\/ru"\)\.then\(\(module\) => module\.ru\),\n\};[\s\S]*locales\/ru\/avatar/,
  );
  const before = await workspace.pending("ru", ["chat", "templates/roles/sales"]);
  assert.deepEqual(before.chat["nested.days"].forms.toSorted(), ["few", "many", "one", "other"]);
  assert.deepEqual(before["templates/roles/sales"], { title: { en: "Sales", tr: "Sales" } });

  assert.deepEqual(before.chat.done.formsIfNeeded.length, 4);
  const done = {
    one: "{{count}} готова",
    few: "{{count}} готовы",
    many: "готово",
    other: "готово",
  };
  await workspace.write("ru", {
    chat: { send: "Отправить {{name}}", done, "nested.days": days },
  });
  assert.deepEqual(await workspace.pending("ru", ["chat"]), { chat: {} });
  assert.deepEqual(await workspace.incomplete(), [{ language: "ru", missing: 1, changed: 0 }]);
  await workspace.write("ru", { "templates/roles/sales": { title: "Продажи" } });
  assert.deepEqual(await workspace.incomplete(), []);

  changeDays("{{count}} full days");
  const again = await workspace.pending("ru", ["chat"]);
  assert.deepEqual(await workspace.incomplete(), [{ language: "ru", missing: 0, changed: 1 }]);
  assert.deepEqual(Object.keys(again.chat), ["nested.days"]);
  assert.deepEqual(again.chat["nested.days"].was, days);
});

test("a translation that breaks its text is refused, and nothing of its file is written", async (t) => {
  const { workspace } = repository(t);
  await assert.rejects(
    workspace.write("ru", { chat: { send: "Отправить", "nested.days": days } }),
    /nothing was written:\n {2}chat: send has the variables/,
  );
  assert.equal(Object.keys((await workspace.pending("ru", ["chat"])).chat).length, 3);
  const done = { one: "{{count}} готова", few: "{{count}} готовы", many: "{{count}} готово" };
  assert.deepEqual(problemsOf("{{count}} done", { ...done, other: "{{count}} готово" }, "ru"), []);
  assert.deepEqual(problemsOf("{{n}} done", done, "ru"), ["is one text"]);
  const entry = { one: "{{count}} day", other: "{{count}} days" };
  assert.deepEqual(problemsOf(entry, { one: "день", other: "дни" }, "ru"), [
    "takes the forms one, few, many, other",
  ]);
  assert.deepEqual(problemsOf("Run `novogent`", "Запустите `новогент`", "ru"), [
    "changes a tag or a text in backticks",
  ]);
});
