import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { readManifests } from "./workspace.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

// Rule sections: every top-level list item and table row under these headings is a rule and must open with a bold title.
export const ruleSections = [
  "Authority and skills",
  "Before changing anything",
  "Execute within scope",
  "Critical platform constraints",
  "Shared state, commands and authorization",
  "Verification and completion",
  "Work records, continuity and reporting",
  "Maintaining this contract",
];
const commandSection = "Important CLI commands";
// A citation is the file name followed by a quoted title; these trees are the places skills, hooks and tooling cite rules from.
const citationRoots = [".agents", "tooling", "docs", ".claude"];
const citationPattern = /AGENTS\.md "([^"\n]+)"/g;
const citationExtensions = new Set([".md", ".mjs", ".js", ".ts", ".json", ".yaml", ".yml"]);
const walkSkip = new Set(["node_modules", "dist", ".turbo"]);
// pnpm subcommands that are built in or run a binary rather than a manifest script.
const pnpmBuiltins = new Set(["install", "add", "remove", "exec", "dlx", "update"]);

function sections(text) {
  const found = [];
  let current = null;
  for (const [index, line] of text.split("\n").entries()) {
    const heading = /^## (.+)$/.exec(line);
    if (heading) {
      current = { heading: heading[1].trim(), lines: [] };
      found.push(current);
    } else if (current) current.lines.push({ number: index + 1, text: line });
  }
  return found;
}

function listItems(lines) {
  // Only the first line of a top-level list item can carry the title; continuations are indented.
  return lines.filter(({ text }) => /^(?:-|\d+\.)\s+\S/.test(text));
}

function titleOf(text) {
  const match = /^(?:-|\d+\.)\s+\*\*([^*\n]+?)\.?\*\*/.exec(text);
  return match?.[1].trim() ?? null;
}

function tableTitles(lines) {
  return lines
    .map(({ number, text }) => {
      const match = /^\|\s*\*\*([^*|\n]+?)\*\*\s*\|/.exec(text);
      return match ? { number, title: match[1].trim() } : null;
    })
    .filter(Boolean);
}

function* walk(directory, accept) {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (walkSkip.has(entry.name) || entry.name.startsWith(".cache")) continue;
    // A symlinked alias (`.claude/skills`) would count one file twice.
    if (entry.isSymbolicLink()) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* walk(path, accept);
    else if (accept(entry.name)) yield path;
  }
}

// Test files build citation strings as fixtures; they are not instruction surfaces.
const citationFile = (name) =>
  citationExtensions.has(extname(name)) && !/\.test\.[cm]?[jt]s$/.test(name);

function checkCitations(root, titles, errors) {
  let count = 0;
  for (const base of citationRoots) {
    const directory = join(root, base);
    if (!existsSync(directory) || !statSync(directory).isDirectory()) continue;
    for (const file of walk(directory, citationFile)) {
      const text = readFileSync(file, "utf8");
      for (const [index, line] of text.split("\n").entries())
        for (const match of line.matchAll(citationPattern)) {
          count += 1;
          if (!titles.has(match[1]))
            errors.push(`${relative(root, file)}:${index + 1}: cites unknown rule "${match[1]}"`);
        }
    }
  }
  return count;
}

// A rule that names its enforcer ("the `hermes-server-only` validator") must name a registered check, or the rule reads as enforced while nothing fails.
export const validatorChecks = "tooling/validate/src/checks";
const validatorNamePattern = /`([a-z0-9]+(?:-[a-z0-9]+)+)` validators?\b/g;
const validatorNameRoots = [".agents", "docs"];
// Work records narrate past states, including validators since deleted.
const validatorNameSkip = ["docs/work"];

function registeredValidators(root) {
  const directory = join(root, validatorChecks);
  if (!existsSync(directory)) return null;
  const ids = new Set();
  for (const file of walk(directory, (name) => name.endsWith(".ts") && !name.endsWith(".test.ts")))
    for (const match of readFileSync(file, "utf8").matchAll(
      /\b(?:id:\s*|[A-Z_]*CHECK_ID\s*=\s*)"([a-z0-9-]+)"/g,
    ))
      ids.add(match[1]);
  return ids;
}

function checkValidatorNames(root, agentsText, errors) {
  const ids = registeredValidators(root);
  const surfaces = [["AGENTS.md", agentsText]];
  for (const base of validatorNameRoots)
    for (const file of walk(join(root, base), (name) => extname(name) === ".md")) {
      const path = relative(root, file);
      if (validatorNameSkip.some((skip) => path.startsWith(`${skip}/`))) continue;
      surfaces.push([path, readFileSync(file, "utf8")]);
    }
  let count = 0;
  for (const [path, text] of surfaces)
    for (const [index, line] of text.split("\n").entries())
      for (const match of line.matchAll(validatorNamePattern)) {
        count += 1;
        if (ids === null)
          errors.push(
            `${path}:${index + 1}: names the \`${match[1]}\` validator, but ${validatorChecks} does not exist`,
          );
        else if (!ids.has(match[1]))
          errors.push(
            `${path}:${index + 1}: names the \`${match[1]}\` validator, which ${validatorChecks} does not register`,
          );
      }
  return count;
}

// Host-specific instruction files shadow AGENTS.md: one CLAUDE.md in or above the working directory switches Claude Code away from it.
const aliasPattern = /^(CLAUDE\.md|CLAUDE\.local\.md|GEMINI\.md)$/;
// `.dev` holds the development Hermes home: local state outside the repository's instructions.
const aliasSkip = new Set(["node_modules", ".git", ".cache", "dist", ".turbo", ".dev"]);

function checkAliases(root, errors) {
  const stack = [root];
  while (stack.length) {
    const directory = stack.pop();
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!aliasSkip.has(entry.name)) stack.push(join(directory, entry.name));
      } else if (aliasPattern.test(entry.name))
        errors.push(
          `${relative(root, join(directory, entry.name))}: host-specific instruction alias; every harness reads AGENTS.md`,
        );
    }
  }
}

function checkLinks(text, root, errors) {
  let count = 0;
  for (const match of text.matchAll(/\[[^\]\n]*\]\(([^)\s]+)\)/g)) {
    const target = match[1];
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(target)) continue;
    count += 1;
    const path = decodeURI(target.split("#")[0]);
    if (path && !existsSync(join(root, path))) errors.push(`link target does not exist: ${target}`);
  }
  return count;
}

const placeholder = (token) => /^<[^>]+>$/.test(token);

/**
 * The script a `pnpm …` command runs and the manifest that must define it:
 * `pnpm <script>` and `pnpm run <script>` name a root script, and
 * `pnpm --filter <package> <script>` a script of that package (any package
 * for a `<package>` placeholder). Built-ins and binaries return null.
 */
export function scriptReference(tokens) {
  if (tokens[0] !== "pnpm") return null;
  let filter = null;
  let index = 1;
  while (index < tokens.length && tokens[index].startsWith("-")) {
    const token = tokens[index];
    if (token === "--filter" || token === "-F") {
      filter = tokens[index + 1] ?? null;
      index += 2;
    } else if (token.startsWith("--filter=")) {
      filter = token.slice("--filter=".length);
      index += 1;
    } else return null;
  }
  if (tokens[index] === "run") index += 1;
  const script = tokens[index];
  if (!script || script.startsWith("-") || script.startsWith("[")) return null;
  if (pnpmBuiltins.has(script) && tokens[index - 1] !== "run") return null;
  return { script, filter };
}

function checkCommands(lines, root, errors) {
  const manifests = readManifests(root);
  const rootScripts = new Set(Object.keys(manifests[0]?.manifest.scripts ?? {}));
  const packages = new Map(
    manifests.slice(1).map(({ manifest }) => [manifest.name, manifest.scripts ?? {}]),
  );
  let count = 0;
  for (const { number, text } of lines) {
    if (!text.startsWith("|")) continue;
    for (const match of text.matchAll(/`([^`]+)`/g)) {
      const reference = scriptReference(match[1].trim().split(/\s+/));
      if (!reference) continue;
      count += 1;
      const { script, filter } = reference;
      if (filter === null) {
        if (!rootScripts.has(script))
          errors.push(`line ${number}: \`pnpm ${script}\` has no script in root package.json`);
      } else if (placeholder(filter)) {
        if (![...packages.values()].some((scripts) => script in scripts))
          errors.push(
            `line ${number}: \`pnpm --filter ${filter} ${script}\` names a script no workspace package defines`,
          );
      } else if (!packages.has(filter))
        errors.push(`line ${number}: \`pnpm --filter ${filter}\` names no workspace package`);
      else if (!(script in packages.get(filter)))
        errors.push(
          `line ${number}: \`pnpm --filter ${filter} ${script}\` has no script in ${filter}`,
        );
    }
  }
  return count;
}

export function checkAgents(root = repository) {
  const text = readFileSync(join(root, "AGENTS.md"), "utf8");
  const errors = [];
  const parsed = sections(text);
  const byHeading = new Map();
  for (const entry of parsed) {
    // A repeated heading would shadow the first occurrence and hide its rules from every check.
    if (byHeading.has(entry.heading)) errors.push(`duplicate heading: ## ${entry.heading}`);
    else byHeading.set(entry.heading, entry);
  }
  for (const heading of ruleSections)
    if (!byHeading.has(heading)) errors.push(`missing rule heading: ## ${heading}`);

  const titles = new Map();
  for (const heading of ruleSections) {
    const section = byHeading.get(heading);
    if (!section) continue;
    const entries = [];
    for (const item of listItems(section.lines)) {
      const title = titleOf(item.text);
      if (!title) {
        errors.push(
          `${heading}: line ${item.number}: rule carries no bold title: ${item.text.slice(0, 60)}…`,
        );
        continue;
      }
      entries.push({ title, number: item.number });
    }
    entries.push(...tableTitles(section.lines));
    for (const entry of entries) {
      if (titles.has(entry.title))
        errors.push(
          `duplicate rule title "${entry.title}" at lines ${titles.get(entry.title)} and ${entry.number}`,
        );
      else titles.set(entry.title, entry.number);
    }
  }
  const rules = titles.size;
  const citations = checkCitations(root, titles, errors);
  checkAliases(root, errors);
  const validators = checkValidatorNames(root, text, errors);

  const links = checkLinks(text, root, errors);
  const commandLines = byHeading.get(commandSection)?.lines ?? [];
  if (!commandLines.length) errors.push(`missing heading: ## ${commandSection}`);
  const commands = checkCommands(commandLines, root, errors);

  return {
    ok: errors.length === 0,
    summary: { rules, sections: ruleSections.length, links, commands, citations, validators },
    errors,
  };
}

function main(args) {
  let json = false;
  let root = repository;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--json") json = true;
    else if (argument === "--root" && args[index + 1]) {
      root = resolve(args[(index += 1)]);
    } else if (argument === "--help" && args.length === 1) {
      process.stdout.write(
        "Usage: pnpm agents:check [--json] [--root PATH]\nValidates AGENTS.md rule titles, citations, headings, local links, the CLI table's pnpm scripts and named validators, and refuses CLAUDE.md/CLAUDE.local.md/GEMINI.md aliases.\n",
      );
      return;
    } else throw new Error(`Unknown or incomplete option: ${argument}`);
  }
  const result = checkAgents(root);
  if (json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else if (result.ok)
    process.stdout.write(
      `Valid: ${result.summary.rules} rules across ${result.summary.sections} sections, ${result.summary.citations} citations, ${result.summary.validators} named validators, ${result.summary.links} local links, ${result.summary.commands} scripts referenced.\n`,
    );
  else process.stderr.write(`${result.errors.join("\n")}\n`);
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
