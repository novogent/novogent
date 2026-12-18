import { spawnSync } from "node:child_process";
import { lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml";

import { checkDecisions } from "./check-decisions.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const sections = [
  "Scope",
  "Procedure",
  "References",
  "Failure handling",
  "Completion",
  "Decisions",
];
const companions = ["brainstorming", "commit-work"];

function read(path) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 256 * 1024)
    throw new Error(`Expected a regular file under 256 KiB: ${path}`);
  return readFileSync(path, "utf8");
}

function markdownFiles(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink())
        throw new Error(`Skill resources must be regular files/directories: ${path}`);
      return entry.isDirectory() ? markdownFiles(path) : entry.name.endsWith(".md") ? [path] : [];
    })
    .sort();
}

function prose(text) {
  return text.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm, "");
}

function links(text) {
  return [...prose(text).matchAll(/\[([^\]\n]+)\]\(([^\s)]+)\)/g)].map((match) => ({
    label: match[1],
    target: match[2],
  }));
}

function section(text, heading) {
  return text.split(`\n## ${heading}\n`)[1]?.split(/\n## /)[0] ?? "";
}

function nonempty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function stringList(value) {
  return Array.isArray(value) && value.every(nonempty) && new Set(value).size === value.length;
}

export function checkSkills(root) {
  root = realpathSync(root);
  const errors = [];
  const skillsDirectory = join(root, ".agents/skills");
  const entries = readdirSync(skillsDirectory, { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.name.startsWith("ng-"))
    .map((entry) => entry.name)
    .sort();
  const known = new Set(names);
  const catalog = new Map();
  const ownership = new Map();
  const descriptions = [];
  const cases = [];
  const seenCases = new Set();
  let linkCount = 0;
  let descriptionCharacters = 0;
  const fail = (path, message) => errors.push(`${relative(root, path)}: ${message}`);
  const decisions = checkDecisions(root);
  errors.push(...decisions.errors);
  for (const [id, record] of decisions.records) catalog.set(id.slice(4), record);
  if (names.length === 0) fail(skillsDirectory, "No ng-* skills found");

  function checkLinks(path, text) {
    for (const link of links(text)) {
      if (/^(?:https?:|mailto:)/.test(link.target)) continue;
      try {
        const [destination, fragment] = link.target.split("#");
        if (isAbsolute(destination) || /^[a-z][a-z\d+.-]*:/i.test(destination))
          throw new Error("Use a repository-relative file link");
        const target = realpathSync(
          resolve(dirname(path), decodeURIComponent(destination || relative(dirname(path), path))),
        );
        const within = relative(root, target);
        if (
          within === ".." ||
          within.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) ||
          isAbsolute(within)
        )
          throw new Error("Link leaves the repository");
        const adr = link.label.match(/^ADR-(\d{3})(?:\b|:)/)?.[1];
        if (adr && target !== catalog.get(adr)?.path)
          throw new Error(`ADR-${adr} label targets another record`);
        if (fragment && target.endsWith(".md")) {
          const anchors = [...prose(read(target)).matchAll(/^#{1,6} (.+)$/gm)].map((match) =>
            match[1]
              .toLowerCase()
              .replace(/[^\p{L}\p{N}_\s-]/gu, "")
              .replace(/\s/g, "-"),
          );
          if (!anchors.includes(decodeURIComponent(fragment)))
            throw new Error("Markdown heading fragment does not resolve");
        }
        linkCount++;
      } catch (error) {
        fail(path, `Invalid link ${link.target}: ${error.code ?? error.message}`);
      }
    }
  }

  for (const name of [...names, ...companions]) {
    const directory = join(skillsDirectory, name);
    const main = join(directory, "SKILL.md");
    try {
      if (!lstatSync(directory).isDirectory())
        throw new Error("Skill directory must be a regular directory");
      const text = read(main);
      const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
      if (!frontmatter) throw new Error("Missing YAML frontmatter");
      const document = parseDocument(frontmatter[1], {
        strict: true,
        uniqueKeys: true,
      });
      if (document.errors.length || document.warnings.length)
        throw new Error(
          `Invalid YAML: ${[...document.errors, ...document.warnings].map((item) => item.code).join(", ")}`,
        );
      const metadata = document.toJS({ maxAliasCount: 0 });
      if (
        !metadata ||
        Array.isArray(metadata) ||
        typeof metadata !== "object" ||
        Object.keys(metadata).sort().join(",") !== "description,name"
      )
        throw new Error("Frontmatter must contain only name and description");
      if (metadata.name !== name || !nonempty(metadata.description))
        throw new Error("Directory/name mismatch or empty description");
      if (metadata.description.length > 600) fail(main, "Description exceeds 600 characters");
      for (const path of markdownFiles(directory)) checkLinks(path, read(path));
      if (!known.has(name)) continue;
      descriptions.push({ name, description: metadata.description });
      descriptionCharacters += metadata.description.length;
      const body = text.slice(frontmatter[0].length);
      const headings = [...prose(body).matchAll(/^## (.+)$/gm)].map((match) => match[1]);
      if (headings.join("|") !== sections.join("|"))
        fail(main, `Expected ordered sections: ${sections.join(", ")}`);
      if ([...prose(body).matchAll(/^# /gm)].length !== 1) fail(main, "Expected one H1");
      if (text.trimEnd().split("\n").length > 100 || text.trim().split(/\s+/).length > 900)
        fail(
          main,
          "Main exceeds 100 lines or 900 words; move conditional detail into a direct reference",
        );
      for (const heading of sections)
        if (!section(`\n${body}`, heading).trim()) fail(main, `Empty section: ${heading}`);
      const directReferences = new Set(
        links(body).map((link) => resolve(directory, link.target.split("#")[0])),
      );
      for (const path of markdownFiles(directory)) {
        if (path !== main && !directReferences.has(path))
          fail(path, "Supporting Markdown must be linked directly from SKILL.md");
      }
      const decisionsText = section(`\n${body}`, "Decisions").trim();
      const primary = links(decisionsText);
      if (primary.length === 0 && decisionsText !== "None owned.")
        fail(main, 'Decisions must link the skill\'s own records or state "None owned."');
      for (const link of primary) {
        const id = link.label.match(/^ADR-(\d{3})\b/)?.[1];
        const decision = catalog.get(id);
        if (!decision) {
          fail(main, `Decisions must link a decision record: ${link.label}`);
          continue;
        }
        if (decision.skill !== name)
          fail(
            main,
            `ADR-${id} lives in ${decision.skill}/decisions; link it from that skill's Decisions`,
          );
        const line = decisionsText.split("\n").find((value) => value.includes(`](${link.target})`));
        if (!line?.includes(decision.status))
          fail(main, `ADR-${id} status must be ${decision.status}`);
        if (ownership.has(id))
          fail(main, `ADR-${id} already has primary procedure owner ${ownership.get(id)}`);
        ownership.set(id, name);
      }
      const evaluationPath = join(directory, "evals/cases.json");
      const evaluations = JSON.parse(read(evaluationPath));
      if (!Array.isArray(evaluations) || evaluations.length < 3)
        throw new Error("Expected at least three evaluation cases");
      let positive = false;
      let negative = false;
      for (const item of evaluations) {
        if (
          !item ||
          Object.keys(item).sort().join(",") !== "expected,id,prompt,reject,select" ||
          !nonempty(item.id) ||
          !nonempty(item.prompt) ||
          !stringList(item.select) ||
          !stringList(item.reject) ||
          !stringList(item.expected) ||
          item.expected.length === 0
        ) {
          fail(evaluationPath, "Invalid case shape or empty expected outcomes");
          continue;
        }
        if (seenCases.has(item.id)) fail(evaluationPath, `Duplicate case ID: ${item.id}`);
        seenCases.add(item.id);
        for (const selected of [...item.select, ...item.reject])
          if (!known.has(selected)) fail(evaluationPath, `Unknown skill: ${selected}`);
        if (item.select.some((selected) => item.reject.includes(selected)))
          fail(evaluationPath, `Contradictory selection: ${item.id}`);
        positive ||= item.select.includes(name);
        negative ||= item.reject.includes(name);
        cases.push({ skill: name, ...item });
      }
      if (!positive || !negative)
        fail(
          evaluationPath,
          "Need both own-skill positive and neighboring negative selection cases",
        );
    } catch (error) {
      fail(main, error.code ?? error.message);
    }
  }
  for (const [id, decision] of catalog)
    if (!ownership.has(id))
      fail(decision.path, `ADR-${id} is not linked from its skill's Decisions`);
  checkLinks(join(root, ".agents/README.md"), read(join(root, ".agents/README.md")));
  return {
    ok: errors.length === 0,
    errors,
    summary: {
      skills: names.length,
      companions: companions.length,
      decisions: ownership.size,
      cases: cases.length,
      links: linkCount,
      descriptionCharacters,
    },
    descriptions,
    cases,
  };
}

/**
 * Paths under `.agents/` whose working-tree content differs from the index:
 * unstaged edits and untracked files. In `--staged` mode an error attributed
 * to one of them belongs to another contributor's in-progress work, while an
 * error on a clean file can still be caused by the staged change and is kept.
 */
export function unstagedSkillPaths(root) {
  const status = spawnSync(
    "git",
    ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--", ".agents"],
    { cwd: root, encoding: "utf8" },
  );
  if (status.status !== 0) throw new Error("git status failed");
  const paths = new Set();
  for (const entry of status.stdout.split("\0")) {
    if (entry.length < 4) continue;
    if (entry.startsWith("??") || entry[1] !== " ") paths.add(entry.slice(3));
  }
  return paths;
}

function main(args) {
  let root = repository;
  let mode = "text";
  let staged = false;
  const seen = new Set();
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (seen.has(argument)) throw new Error(`Duplicate option: ${argument}`);
    seen.add(argument);
    if (argument === "--root" && args[index + 1] && !args[index + 1].startsWith("--"))
      root = resolve(args[++index]);
    else if (argument === "--staged") staged = true;
    else if (["--json", "--eval-input"].includes(argument) && mode === "text")
      mode = argument.slice(2);
    else if (argument === "--help" && args.length === 1) {
      process.stdout.write(
        "Usage: pnpm skills:check [--json | --eval-input] [--root PATH] [--staged]\nRead-only format, local-link, decision-record, decision-catalog and scenario-contract checks.\n--staged ignores errors in .agents/ files with unstaged or untracked changes, for the pre-commit hook.\n--eval-input emits descriptions/prompts without selection labels or expected answers.\nThis does not run a model or prove skill activation.\n",
      );
      return;
    } else throw new Error(`Unknown, conflicting, or incomplete option: ${argument}`);
  }
  const result = checkSkills(root);
  if (staged) {
    const unstaged = unstagedSkillPaths(root);
    result.errors = result.errors.filter(
      (error) => !unstaged.has(error.slice(0, error.indexOf(": "))),
    );
    result.ok = result.errors.length === 0;
  }
  if (mode === "eval-input" && result.ok) {
    process.stdout.write(
      `${JSON.stringify({ descriptions: result.descriptions, cases: result.cases.map(({ id, prompt }) => ({ id, prompt })) }, null, 2)}\n`,
    );
  } else if (mode !== "text")
    process.stdout.write(
      `${JSON.stringify({ ok: result.ok, summary: result.summary, errors: result.errors }, null, 2)}\n`,
    );
  else if (result.ok)
    process.stdout.write(
      `Valid: ${result.summary.skills} Novogent skills, ${result.summary.companions} companion skills, ${result.summary.decisions} decision owners, ${result.summary.cases} scenario contracts, ${result.summary.links} local links.\nDescriptions: ${result.summary.descriptionCharacters} characters. Model selection and procedure behavior require separate evaluation.\n`,
    );
  else process.stderr.write(`${result.errors.join("\n")}\n`);
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.code ?? error.message}\n`);
    process.exitCode = 1;
  }
}
