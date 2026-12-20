import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml";

import { checkDecisions } from "./check-decisions.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const SKILL = "novogent";
/** Decisions is written only by a reference that owns a record. */
const sections = [
  "Scope",
  "Procedure",
  "References",
  "Failure handling",
  "Completion",
  "Decisions",
];
const limits = {
  // The Agent Skills format caps a description at 1024 characters.
  description: 1024,
  router: { lines: 110, words: 1300 },
  reference: { lines: 100, words: 1000 },
  // About 12,000 tokens, the most one topic may add to a reader's context.
  topicBytes: 48 * 1024,
};

function read(path) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 256 * 1024)
    throw new Error(`Expected a regular file under 256 KiB: ${path}`);
  return readFileSync(path, "utf8");
}

function files(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink())
        throw new Error(`Skill resources must be regular files/directories: ${path}`);
      return entry.isDirectory() ? files(path) : [path];
    })
    .sort();
}

const markdownFiles = (directory) => files(directory).filter((path) => path.endsWith(".md"));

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
  return `\n${text}`.split(`\n## ${heading}\n`)[1]?.split(/\n## /)[0] ?? "";
}

function nonempty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function stringList(value) {
  return Array.isArray(value) && value.every(nonempty) && new Set(value).size === value.length;
}

function exceeds(text, { lines, words }) {
  return text.trimEnd().split("\n").length > lines || text.trim().split(/\s+/).length > words;
}

/** Splits SKILL.md into its validated metadata and its body. */
function parseSkill(text) {
  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!frontmatter) throw new Error("Missing YAML frontmatter");
  const document = parseDocument(frontmatter[1], { strict: true, uniqueKeys: true });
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
  if (metadata.name !== SKILL || !nonempty(metadata.description))
    throw new Error("Directory/name mismatch or empty description");
  return { metadata, body: text.slice(frontmatter[0].length) };
}

/** The routing rows of SKILL.md: a table row whose last cell is one link to a top-level reference. */
export function routes(body) {
  return [
    ...prose(body).matchAll(
      /^\| (.+) \| \[([a-z0-9-]+)\]\(references\/([a-z0-9-]+)\.md\) \|\s*$/gm,
    ),
  ].map((match) => ({ work: match[1], label: match[2], name: match[3] }));
}

/**
 * Checks the one Novogent skill: the router in SKILL.md, a reference per routing row, the topics
 * each reference links, the decision records with their owning reference, and the routing cases.
 */
export function checkSkills(root) {
  root = realpathSync(root);
  const errors = [];
  const skillsDirectory = join(root, ".agents/skills");
  const directory = join(skillsDirectory, SKILL);
  const main = join(directory, "SKILL.md");
  const referencesDirectory = join(directory, "references");
  const evalsDirectory = join(directory, "evals");
  const ownership = new Map();
  const cases = [];
  const seenCases = new Set();
  let linkCount = 0;
  let topicCount = 0;
  let body = "";
  let description = "";
  const fail = (path, message) => errors.push(`${relative(root, path)}: ${message}`);
  const attempt = (path, check) => {
    try {
      return check();
    } catch (error) {
      fail(path, error.code ?? error.message);
      return undefined;
    }
  };
  const decisions = checkDecisions(root);
  errors.push(...decisions.errors);

  function checkLinks(path, text, only = () => true) {
    for (const link of links(text)) {
      if (/^(?:https?:|mailto:)/.test(link.target) || !only(link.target)) continue;
      try {
        const [destination, fragment] = link.target.split("#");
        if (isAbsolute(destination) || /^[a-z][a-z\d+.-]*:/i.test(destination))
          throw new Error("Use a repository-relative file link");
        const target = realpathSync(
          resolve(dirname(path), decodeURIComponent(destination || relative(dirname(path), path))),
        );
        const within = relative(root, target);
        if (within === ".." || within.startsWith(`..${sep}`) || isAbsolute(within))
          throw new Error("Link leaves the repository");
        const adr = link.label.match(/^(ADR-\d{3})(?:\b|:)/)?.[1];
        if (adr && target !== decisions.records.get(adr)?.path)
          throw new Error(`${adr} label targets another record`);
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

  function checkReference(name) {
    const path = join(referencesDirectory, `${name}.md`);
    const text = read(path);
    const headings = [...prose(text).matchAll(/^## (.+)$/gm)].map((match) => match[1]);
    const expected = headings.includes("Decisions") ? sections : sections.slice(0, -1);
    if (headings.join("|") !== expected.join("|"))
      fail(path, `Expected ordered sections: ${expected.join(", ")}`);
    if ([...prose(text).matchAll(/^# /gm)].length !== 1) fail(path, "Expected one H1");
    if (exceeds(text, limits.reference))
      fail(
        path,
        `Exceeds ${limits.reference.lines} lines or ${limits.reference.words} words; move conditional detail into a topic under references/${name}/`,
      );
    for (const heading of expected)
      if (!section(text, heading).trim()) fail(path, `Empty section: ${heading}`);

    const owned = section(text, "Decisions").trim();
    const owns = links(owned);
    if (expected === sections && owns.length === 0)
      fail(path, "Decisions links the records this reference owns; drop the section without one");
    for (const link of owns) {
      const id = link.label.match(/^ADR-\d{3}\b/)?.[0];
      const record = decisions.records.get(id);
      if (!record) {
        fail(path, `Decisions must link a decision record: ${link.label}`);
        continue;
      }
      const line = owned.split("\n").find((value) => value.includes(`](${link.target})`));
      if (!line?.includes(record.status)) fail(path, `${id} status must be ${record.status}`);
      if (ownership.has(id)) fail(path, `${id} already belongs to ${ownership.get(id)}`);
      else ownership.set(id, name);
    }

    const topics = join(referencesDirectory, name);
    if (!existsSync(topics)) return;
    const linked = new Set(
      links(text).map((link) => resolve(referencesDirectory, link.target.split("#")[0])),
    );
    for (const topic of files(topics)) {
      topicCount++;
      if (dirname(topic) !== topics || !topic.endsWith(".md"))
        fail(topic, "A topic is one Markdown file directly under its reference's folder");
      else if (!linked.has(topic))
        fail(topic, `A topic must be linked directly from references/${name}.md`);
      const { size } = lstatSync(topic);
      if (size > limits.topicBytes)
        fail(topic, `${size} bytes exceed ${limits.topicBytes}; split the topic by what is read`);
    }
  }

  function checkCases(name, known) {
    const path = join(evalsDirectory, `${name}.json`);
    const evaluations = JSON.parse(read(path));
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
        fail(path, "Invalid case shape or empty expected outcomes");
        continue;
      }
      if (seenCases.has(item.id)) fail(path, `Duplicate case ID: ${item.id}`);
      seenCases.add(item.id);
      for (const selected of [...item.select, ...item.reject])
        if (!known.has(selected)) fail(path, `Unknown reference: ${selected}`);
      if (item.select.some((selected) => item.reject.includes(selected)))
        fail(path, `Contradictory selection: ${item.id}`);
      positive ||= item.select.includes(name);
      negative ||= item.reject.includes(name);
      cases.push({ reference: name, ...item });
    }
    if (!positive || !negative)
      fail(path, "Need a case that selects this reference and one that rejects it");
  }

  for (const entry of readdirSync(skillsDirectory, { withFileTypes: true })) {
    const path = join(skillsDirectory, entry.name);
    if (entry.name.startsWith("ng-"))
      fail(path, `Novogent has one skill; add a reference under skills/${SKILL} instead`);
    else if (entry.name !== SKILL && entry.isDirectory())
      // Library skills are not checked, only their links into this one, which a rename would break.
      attempt(path, () => {
        for (const file of markdownFiles(path))
          checkLinks(file, read(file), (target) => target.includes(`/${SKILL}/`));
      });
  }

  let routed = [];
  attempt(main, () => {
    if (!lstatSync(directory).isDirectory())
      throw new Error("Skill directory must be a regular directory");
    const skill = parseSkill(read(main));
    body = skill.body;
    description = skill.metadata.description;
    if (description.length > limits.description)
      fail(main, `Description exceeds ${limits.description} characters`);
    if (exceeds(body, limits.router))
      fail(main, `Exceeds ${limits.router.lines} lines or ${limits.router.words} words`);
    routed = routes(body);
    if (routed.length === 0) throw new Error("No routing row links a reference");
    for (const path of markdownFiles(directory)) checkLinks(path, read(path));

    const known = new Set();
    for (const { label, name } of routed) {
      if (label !== name) fail(main, `Routing label ${label} must be the reference name ${name}`);
      if (known.has(name)) fail(main, `Reference routed twice: ${name}`);
      known.add(name);
    }
    for (const entry of readdirSync(referencesDirectory, { withFileTypes: true })) {
      const name = entry.name.replace(/\.md$/, "");
      const path = join(referencesDirectory, entry.name);
      if (entry.isDirectory()) {
        if (!existsSync(`${path}.md`)) fail(path, `A topic folder needs references/${name}.md`);
      } else if (!known.has(name)) fail(path, "No routing row in SKILL.md links this reference");
    }
    for (const entry of readdirSync(evalsDirectory))
      if (!known.has(entry.replace(/\.json$/, "")))
        fail(join(evalsDirectory, entry), "Cases must be named after a routed reference");
    for (const name of known) {
      attempt(join(referencesDirectory, `${name}.md`), () => checkReference(name));
      attempt(join(evalsDirectory, `${name}.json`), () => checkCases(name, known));
    }
  });

  const index = join(root, ".agents/README.md");
  for (const [id, record] of decisions.records) {
    const owner = ownership.get(id);
    if (!owner) fail(record.path, `${id} is not linked from any reference's Decisions`);
    else if (record.area && record.area !== owner)
      fail(index, `Catalog names ${record.area} as the area of ${id}, but ${owner} owns it`);
  }
  checkLinks(index, read(index));
  return {
    ok: errors.length === 0,
    errors,
    summary: {
      references: routed.length,
      topics: topicCount,
      decisions: ownership.size,
      cases: cases.length,
      links: linkCount,
    },
    description,
    body,
    references: routed.map(({ name, work }) => ({ name, work })),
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
        "Usage: pnpm skills:check [--json | --eval-input] [--root PATH] [--staged]\nRead-only checks of the Novogent skill: routing table, reference and topic form, local links, decision records, decision catalog and scenario contracts.\n--staged ignores errors in .agents/ files with unstaged or untracked changes, for the pre-commit hook.\n--eval-input emits the routing rows and prompts without selection labels or expected answers.\nThis does not run a model or prove skill activation.\n",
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
      `${JSON.stringify({ references: result.references, cases: result.cases.map(({ id, prompt }) => ({ id, prompt })) }, null, 2)}\n`,
    );
  } else if (mode !== "text")
    process.stdout.write(
      `${JSON.stringify({ ok: result.ok, summary: result.summary, errors: result.errors }, null, 2)}\n`,
    );
  else if (result.ok)
    process.stdout.write(
      `Valid: ${basename(SKILL)} skill with ${result.summary.references} references, ${result.summary.topics} topics, ${result.summary.decisions} owned decisions, ${result.summary.cases} scenario contracts and ${result.summary.links} local links.\nModel selection and procedure behavior require separate evaluation.\n`,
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
