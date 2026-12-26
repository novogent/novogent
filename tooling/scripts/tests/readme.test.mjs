import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const folder = join(repository, "docs/readme");
const translations = readdirSync(folder).filter((name) => /^README\..+\.md$/.test(name));

const targets = (text) =>
  [...text.matchAll(/\]\(([^)\s]+)\)|(?:src|srcset)="([^"]+)"/g)].map(([, a, b]) => a ?? b);

const local = (file, text) =>
  targets(text)
    .filter((target) => !/^(https?:|#)/.test(target))
    .map((target) => relative(repository, resolve(dirname(file), target.split("#")[0])));

/** What a translation shares with the English page: headings, lists, details, code and images. */
function outline(file, text) {
  const code = [...text.matchAll(/^```[\s\S]*?^```/gm)].map(([block]) => block);
  const prose = text.replace(/^```[\s\S]*?^```/gm, "```");
  return {
    code,
    blocks: [...prose.matchAll(/^(#+ |- |\d+\. |<details>|```)/gm)].map(([, mark]) => mark),
    images: local(file, text).filter((path) => path.endsWith(".webp")),
    downloads: targets(text).filter((target) => target.includes("novogent.ai/download/")),
  };
}

const english = join(repository, "README.md");
const source = readFileSync(english, "utf8");

test("every link and image of the README and its translations points to a file", () => {
  for (const file of [english, ...translations.map((name) => join(folder, name))]) {
    const missing = local(file, readFileSync(file, "utf8")).filter(
      (path) => !existsSync(join(repository, path)),
    );
    assert.deepEqual(missing, [], relative(repository, file));
  }
});

test("each translation has the parts of README.md and links to every other language", () => {
  assert.ok(translations.length > 0);
  for (const name of translations) {
    const file = join(folder, name);
    const text = readFileSync(file, "utf8");
    assert.deepEqual(outline(file, text), outline(english, source), name);
    assert.ok(source.includes(`](docs/readme/${name})`), `README.md does not link to ${name}`);
    for (const other of translations.filter((entry) => entry !== name)) {
      assert.ok(text.includes(`](${other})`), `${name} does not link to ${other}`);
    }
  }
});
