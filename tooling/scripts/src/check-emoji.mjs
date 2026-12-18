import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

// Text symbols such as ✓ ✕ ⚠ ❯ have text presentation by default and stay allowed.
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\u{FE0F}|\p{Regional_Indicator}/u;
const BINARY =
  /\.(png|jpe?g|gif|webp|avif|ico|bmp|svgz|woff2?|ttf|otf|eot|pdf|zip|gz|tgz|br|mp[34]|webm|mov|wasm)$/i;
const SKIPPED = new Set(["pnpm-lock.yaml"]);
// The skills Novogent owns, as in check-skills.mjs; every other skill is vendor text it does not edit.
const OWNED_SKILL = /^\.agents\/skills\/(ng-[^/]+|brainstorming|commit-work)\//;

/** True when the path is outside the check: binary, the lockfile, or a vendor skill. */
export const isExempt = (path) =>
  BINARY.test(path) ||
  SKIPPED.has(path) ||
  (path.startsWith(".agents/skills/") && !OWNED_SKILL.test(path));

const codePoint = (hex) => {
  const value = Number.parseInt(hex, 16);
  return value <= 0x10ffff ? String.fromCodePoint(value) : "";
};

/** Decode the escape spellings an emoji hides behind in source, YAML and HTML. */
export const decodeEscapes = (line) =>
  line
    .replace(/\\u([dD][89abAB][0-9a-fA-F]{2})\\u([dD][c-fC-F][0-9a-fA-F]{2})/g, (_, high, low) =>
      String.fromCharCode(Number.parseInt(high, 16), Number.parseInt(low, 16)),
    )
    .replace(/\\U([0-9a-fA-F]{8})/g, (_, hex) => codePoint(hex))
    .replace(/\\u\{([0-9a-fA-F]{1,6})\}/g, (_, hex) => codePoint(hex))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => codePoint(hex))
    .replace(/&#x([0-9a-fA-F]{1,6});/g, (_, hex) => codePoint(hex))
    .replace(/&#([0-9]{1,7});/g, (_, decimal) => codePoint(Number(decimal).toString(16)));

/** Every line of `text` that contains an emoji, literally or escaped. */
export const findEmoji = (text) => {
  const found = [];
  text.split("\n").forEach((line, index) => {
    if (EMOJI.test(line) || EMOJI.test(decodeEscapes(line)))
      found.push({ line: index + 1, text: line.trim().slice(0, 120) });
  });
  return found;
};

const git = (root, args) =>
  execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });

/**
 * Run `find` over every tracked text file, or with `staged` over the staged
 * content, skipping paths `exempt` accepts; each hit becomes a `path:line: text` error.
 */
export function scanTracked(root, { staged = false } = {}, find, exempt = isExempt) {
  const paths = (
    staged
      ? git(root, ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"])
      : git(root, ["ls-files", "-z"])
  )
    .split("\0")
    .filter(Boolean);
  const errors = [];
  let scanned = 0;
  for (const path of paths) {
    if (exempt(path)) continue;
    let text;
    try {
      text = staged ? git(root, ["show", `:${path}`]) : readFileSync(join(root, path), "utf8");
    } catch {
      continue;
    }
    if (text.includes("\0")) continue;
    scanned += 1;
    for (const hit of find(text)) errors.push(`${path}:${hit.line}: ${hit.text}`);
  }
  return { ok: errors.length === 0, scanned, errors };
}

export const checkEmoji = (root, options = {}) => scanTracked(root, options, findEmoji);

function main(args) {
  let staged = false;
  let root = repository;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--staged") staged = true;
    else if (argument === "--root" && args[index + 1]) root = resolve(args[(index += 1)]);
    else if (argument === "--help" && args.length === 1) {
      process.stdout.write(
        'Usage: pnpm emoji:check [--staged] [--root PATH]\nRefuses an emoji, literal or escaped, in a tracked file (or, with --staged, a staged file) outside vendor skills (AGENTS.md "No emoji in source or documentation").\n',
      );
      return;
    } else throw new Error(`Unknown or incomplete option: ${argument}`);
  }
  const result = checkEmoji(root, { staged });
  if (result.ok) process.stdout.write(`Valid: no emoji in ${result.scanned} files.\n`);
  else
    process.stderr.write(
      `${result.errors.join("\n")}\n${result.errors.length} lines contain emoji. Use an owned icon in UI and words in logs, docs and messages (AGENTS.md "No emoji in source or documentation").\n`,
    );
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
