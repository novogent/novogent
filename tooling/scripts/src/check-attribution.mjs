import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { isExempt, scanTracked } from "./check-emoji.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

// Phrases that pin a rule, decision or record on a person: a request, a choice,
// a date or a habit of the maintainer. A role's present-tense condition ("when
// the maintainer asks", "the maintainer requests work") stays allowed.
const ATTRIBUTION = [
  /\bmaintainer's (?:decisions?|requests?|answers?|choices?|preferences?|words|other)\b/i,
  /\bmaintainer (?:decision|request|answer|choice)\b/i,
  /\b(?:the|a) maintainer (?:asked|chose|decided|wanted|wants|corrected|opened|raised|authorized|accepted|rejected|approved|said|preferred|prefers|requested|insisted)\b/i,
  /\bby (?:the )?maintainer\b|\(maintainer\b|\bmaintainer-defined\b/i,
  /\bmaintainer\b[^.\n]{0,40}\b20\d\d-\d\d-\d\d\b/i,
  /\b[Mm]aintainer (?:usually |often |mostly )?(?:writes|speaks) (?:in )?[A-Z][a-z]+/,
];
// This check and its test spell the phrases they refuse.
const SELF = new Set([
  "tooling/scripts/src/check-attribution.mjs",
  "tooling/scripts/tests/check-attribution.test.mjs",
]);

const FIX =
  'State the rule, decision or fact and its reason without who asked, decided or prefers it, or when (AGENTS.md "Keep credentials and personal data out").';

/** Every line of `text` that attributes a rule, decision or record to the maintainer. */
export const findAttribution = (text) => {
  const found = [];
  text.split("\n").forEach((line, index) => {
    if (ATTRIBUTION.some((pattern) => pattern.test(line)))
      found.push({ line: index + 1, text: line.trim().slice(0, 120) });
  });
  return found;
};

export const checkAttribution = (root, options = {}) =>
  scanTracked(root, options, findAttribution, (path) => isExempt(path) || SELF.has(path));

/** The commit message in `file`, without the comment lines git adds. */
const messageText = (file) =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => !line.startsWith("#"))
    .join("\n");

function main(args) {
  let staged = false;
  let message = null;
  let root = repository;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--staged") staged = true;
    else if (argument === "--message" && args[index + 1]) message = resolve(args[(index += 1)]);
    else if (argument === "--root" && args[index + 1]) root = resolve(args[(index += 1)]);
    else if (argument === "--help" && args.length === 1) {
      process.stdout.write(
        `Usage: pnpm attribution:check [--staged] [--message FILE] [--root PATH]\nRefuses a line that attributes a rule, decision or record to the maintainer in a tracked file, a staged file (--staged) or a commit message (--message). ${FIX}\n`,
      );
      return;
    } else throw new Error(`Unknown or incomplete option: ${argument}`);
  }
  const errors = message
    ? findAttribution(messageText(message)).map((hit) => `commit message:${hit.line}: ${hit.text}`)
    : checkAttribution(root, { staged }).errors;
  if (errors.length === 0) {
    process.stdout.write("Valid: nothing is attributed to the maintainer.\n");
    return;
  }
  process.stderr.write(
    `${errors.join("\n")}\n${errors.length} lines attribute to the maintainer. ${FIX}\n`,
  );
  process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
