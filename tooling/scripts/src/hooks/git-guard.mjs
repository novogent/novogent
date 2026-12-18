#!/usr/bin/env node
/**
 * PreToolUse(Bash) guard for the shared-state rules in AGENTS.md: history
 * rewrites, working-tree discards, blanket staging, root-wide checks, test or
 * typecheck runs that skip the heavy-check lock, migration hazards, and a push
 * of a commit that `pnpm run ci` has not passed.
 *
 * The checkout is long-lived and dirty with other contributors' work, so a
 * single discarding command is unrecoverable; these are blocked, not warned.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { classifyRewrite, heredocBodies, heredocCount, trackedPaths } from "./edit-guard.mjs";
import { block, isEntryPoint, pass, readPayload, repositoryRoot } from "./hook-io.mjs";
import {
  AUTH_SCHEMA,
  classifyGenerate,
  classifyMigrationRemoval,
  dirtySchemaSources,
  runsAuthGenerate,
  runsMigrationGenerate,
} from "./migration-guard.mjs";
import { readWrites, recordWrite } from "./session-start.mjs";

const TOKEN = /(?:[^\s"']+|"[^"]*"|'[^']*')+/g;
const PREFIXES = new Set(["sudo", "command", "env", "time", "nohup", "exec"]);
const ROOT_SCRIPTS = new Set(["check-types", "test", "build"]);
const FILTER_FLAGS = new Set(["--filter", "-F", "--dir", "-C", "--filter-prod"]);
const PROTECTED_BRANCH = "main";

const unquote = (token) =>
  token.replace(/"([^"]*)"|'([^']*)'/g, (_, double, single) => double ?? single);

const HEREDOC = /<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/;

/** Drop heredoc bodies: they are data fed to a program, not commands. */
export const stripHeredocBodies = (command) => {
  const lines = command.split("\n");
  const kept = [];
  let terminator = null;
  for (const line of lines) {
    if (terminator) {
      if (line.trim() === terminator) terminator = null;
      continue;
    }
    kept.push(line);
    const match = HEREDOC.exec(line);
    if (match) terminator = match[2];
  }
  return kept.join("\n");
};

/**
 * Split a shell command into independently executed segments. Command
 * substitution is treated as a separator so `$(git stash)` is inspected too;
 * over-segmenting is safe because every rule keys off a segment's first word.
 */
export const segmentCommand = (input) => {
  const command = stripHeredocBodies(input);
  const segments = [];
  let current = "";
  let quote = null;
  for (let i = 0; i < command.length; i++) {
    const char = command[i];
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    const pair = command.slice(i, i + 2);
    if (pair === "&&" || pair === "||" || pair === "$(") {
      segments.push(current);
      current = "";
      i++;
      continue;
    }
    if (";|\n&`(){}".includes(char)) {
      segments.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  segments.push(current);
  return segments.map((segment) => segment.trim()).filter(Boolean);
};

export const tokenize = (segment) => {
  const tokens = (segment.match(TOKEN) ?? []).map(unquote);
  let start = 0;
  // Leading `VAR=value`, `sudo`, `time` … do not change which program runs.
  while (
    start < tokens.length &&
    (PREFIXES.has(tokens[start]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[start]))
  )
    start++;
  return tokens.slice(start);
};

/** `HUSKY=0 git commit …` or `export HUSKY=0` turns the pre-commit and commit-msg hooks off. */
const disablesHooks = (segment) => {
  const tokens = (segment.match(TOKEN) ?? []).map(unquote);
  const start = tokens[0] === "export" || tokens[0] === "env" ? 1 : 0;
  for (const token of tokens.slice(start)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*=/.test(token)) return false;
    if (/^HUSKY=0$/.test(token)) return true;
  }
  return false;
};

const splitFlags = (tokens, valueFlags = new Set()) => {
  const flags = [];
  const positionals = [];
  let separator = false;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === "--") {
      separator = true;
      continue;
    }
    if (token.startsWith("-") && token !== "-") {
      const name = token.includes("=") ? token.slice(0, token.indexOf("=")) : token;
      flags.push(name);
      if (valueFlags.has(name) && !token.includes("=")) i++;
      continue;
    }
    positionals.push(token);
  }
  return { flags, positionals, separator };
};

const hasFlag = (flags, ...names) => names.some((name) => flags.includes(name));

const rule = (reason) => ({ blocked: true, reason });

const git = (cwd, args) => {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : null;
};

/** Where `pnpm run ci` records a commit that passed every step (`ci.mjs`). */
export const greenMarker = (root, commit) => join(root, ".cache", "ci", `${commit}.json`);

/** True when `ci.mjs` recorded a full green run for exactly this commit. */
export const isGreen = (root, commit) => {
  try {
    const marker = JSON.parse(readFileSync(greenMarker(root, commit), "utf8"));
    return marker?.commit === commit && marker?.status === "green";
  } catch {
    return false;
  }
};

const PUSH_VALUE_FLAGS = new Set(["--repo", "--receive-pack", "--exec", "-o", "--push-option"]);

/**
 * `main` is pushed only as a commit that passed `pnpm run ci`
 * (AGENTS.md "Push a green main only"). Every refspec's source must resolve to
 * a commit with a green marker; a bare push sends HEAD. Force pushes and
 * deleting `main` rewrite published history, and `--all`, `--mirror` and
 * `--tags` push refs the guard cannot verify one by one.
 */
export const classifyPush = (args, repo) => {
  const { flags, positionals } = splitFlags(args, PUSH_VALUE_FLAGS);
  if (hasFlag(flags, "--force", "-f", "--force-with-lease", "--force-if-includes"))
    return rule(
      `Blocked: a force push rewrites published history (AGENTS.md "Never discard shared work").`,
    );
  if (hasFlag(flags, "--dry-run", "-n")) return null;
  const refspecs = positionals.slice(1);
  if (refspecs.some((refspec) => refspec.startsWith("+")))
    return rule(
      `Blocked: a \`+\` refspec force-pushes and rewrites published history (AGENTS.md "Never discard shared work").`,
    );
  if (hasFlag(flags, "--all", "--mirror", "--tags"))
    return rule(
      `Blocked: \`git push ${flags.find((flag) => ["--all", "--mirror", "--tags"].includes(flag))}\` pushes refs whose gate the guard cannot verify one by one (AGENTS.md "Push a green main only"); push an explicit refspec.`,
    );
  const deleting = hasFlag(flags, "--delete", "-d");
  const destination = (refspec) =>
    refspec
      .split(":")
      .pop()
      .replace(/^refs\/heads\//, "");
  if (deleting || refspecs.some((refspec) => refspec.startsWith(":"))) {
    const deleted = deleting
      ? refspecs
      : refspecs.filter((r) => r.startsWith(":")).map((r) => r.slice(1));
    if (deleted.some((name) => destination(name) === PROTECTED_BRANCH))
      return rule(
        `Blocked: deleting the remote \`main\` discards published history (AGENTS.md "Never discard shared work").`,
      );
    if (deleting) return null;
  }
  // Outside this repository the green-marker rule has no gate to read.
  if (!repo.inRepository()) return null;
  const sources = (refspecs.length === 0 ? ["HEAD"] : refspecs)
    .filter((refspec) => !refspec.startsWith(":"))
    .map((refspec) => refspec.split(":")[0] || "HEAD");
  for (const source of sources) {
    const commit = repo.resolve(source);
    if (!commit)
      return rule(
        `Blocked: \`${source}\` does not resolve to a commit, so its \`pnpm run ci\` result cannot be checked (AGENTS.md "Push a green main only").`,
      );
    if (!repo.isGreen(commit))
      return rule(
        `Blocked: ${source} (${commit.slice(0, 12)}) has no green \`pnpm run ci\` run on a clean tree (AGENTS.md "Push a green main only"). Run \`pnpm run ci\` with that commit checked out and no tracked changes; it records the commit in .cache/ci/ when every step passes.`,
      );
  }
  return null;
};

const BYPASS = `bypasses the repository's commit guards (AGENTS.md "Never discard shared work")`;

const classifyGit = (tokens, exists, repo) => {
  const [, ...rest] = tokens;
  // Skip git's own options (`git -C dir status`) to reach the subcommand.
  let index = 0;
  while (index < rest.length && rest[index].startsWith("-")) {
    if (rest[index] === "-c" && /^core\.hooksPath=/i.test(rest[index + 1] ?? ""))
      return rule(`Blocked: overriding core.hooksPath ${BYPASS}.`);
    if (rest[index] === "-C" || rest[index] === "-c") index++;
    index++;
  }
  const subcommand = rest[index];
  const args = rest.slice(index + 1);
  if (!subcommand) return null;

  if (args.includes("--no-verify") || (subcommand === "commit" && args.includes("-n")))
    return rule(`Blocked: --no-verify ${BYPASS}.`);

  switch (subcommand) {
    case "stash": {
      // `git stash list` and `git stash show` read only; every other form moves the shared tree.
      if (args[0] === "list" || args[0] === "show") return null;
      return rule(
        `Blocked: git stash removes other contributors' uncommitted work from this long-lived dirty checkout (AGENTS.md "Never stash").`,
      );
    }
    // Every form touches shared state: --hard/--merge discard the working tree,
    // a mixed reset empties the index other agents staged into, and a commit
    // target rewrites history.
    case "reset":
      return rule(
        `Blocked: git reset in any form discards the shared index, working tree or history; unstage your own paths with git restore --staged <path> and undo a commit with git revert (AGENTS.md "Never discard shared work").`,
      );
    case "clean":
      return rule(
        `Blocked: git clean deletes untracked files belonging to other contributors (AGENTS.md "Never discard shared work").`,
      );
    case "restore": {
      const { flags, positionals, separator } = splitFlags(args, new Set(["--source", "-s"]));
      const stagedOnly = hasFlag(flags, "--staged", "-S") && !hasFlag(flags, "--worktree", "-W");
      if (stagedOnly) return null;
      if (positionals.length === 0 && !separator) return null;
      return rule(
        `Blocked: git restore without --staged overwrites working-tree changes (AGENTS.md "Never discard shared work").`,
      );
    }
    case "switch": {
      const { flags } = splitFlags(args, new Set(["-c", "-C", "--create", "--force-create"]));
      if (hasFlag(flags, "-f", "--force", "--discard-changes"))
        return rule(
          `Blocked: git switch --discard-changes overwrites working-tree changes (AGENTS.md "Never discard shared work").`,
        );
      return null;
    }
    case "checkout": {
      const { flags, positionals, separator } = splitFlags(args, new Set(["-c", "--conflict"]));
      if (hasFlag(flags, "-f", "--force"))
        return rule(
          `Blocked: git checkout --force overwrites working-tree changes (AGENTS.md "Never discard shared work").`,
        );
      if (hasFlag(flags, "-b", "-B", "--orphan", "--detach", "--track", "-t")) return null;
      if (separator)
        return rule(
          `Blocked: git checkout with a pathspec discards working-tree changes (AGENTS.md "Never discard shared work").`,
        );
      if (positionals.length > 1)
        return rule(
          `Blocked: git checkout <ref> <path> discards working-tree changes (AGENTS.md "Never discard shared work").`,
        );
      // A single argument is a branch unless it names something on disk.
      if (positionals.length === 1 && exists(positionals[0]))
        return rule(
          `Blocked: git checkout <path> discards working-tree changes (AGENTS.md "Never discard shared work").`,
        );
      return null;
    }
    case "push":
      return classifyPush(args, repo);
    case "commit": {
      const { flags } = splitFlags(args);
      if (hasFlag(flags, "--amend"))
        return rule(
          `Blocked: git commit --amend rewrites an existing commit (AGENTS.md "Never discard shared work").`,
        );
      return null;
    }
    case "rebase": {
      const { flags } = splitFlags(args);
      // Recovery from an in-progress rebase must stay possible.
      if (hasFlag(flags, "--abort", "--quit")) return null;
      return rule(
        `Blocked: git rebase rewrites history in a shared checkout (AGENTS.md "Never discard shared work"); git rebase --abort is allowed.`,
      );
    }
    case "filter-branch":
    case "filter-repo":
      return rule(
        `Blocked: git ${subcommand} rewrites every commit (AGENTS.md "Never discard shared work").`,
      );
    case "add": {
      const { flags, positionals } = splitFlags(args);
      if (
        hasFlag(flags, "-A", "--all", "-a", "-u", "--update") ||
        positionals.some((path) => path === "." || path === ":/" || path === "*")
      )
        return rule(
          `Blocked: blanket staging sweeps in other contributors' work (AGENTS.md "Commit as work completes"); stage the paths this task touched.`,
        );
      return null;
    }
    default:
      return null;
  }
};

/**
 * `pnpm test`, `pnpm run build`, `pnpm -r check-types` and an unfiltered
 * `turbo run test|check-types|build` run every package at once; `pnpm run ci`
 * is the root-wide gate and `--filter` scopes a check to one package.
 */
const classifyPackageRunner = (tokens) => {
  let [runner, ...rest] = tokens;
  // `pnpm exec turbo …`, `npx turbo …` and `pnpm turbo …` run the same turbo.
  if (runner !== "turbo") {
    const { positionals } = splitFlags(rest, FILTER_FLAGS);
    const [first, second] = positionals;
    const viaTurbo =
      first === "turbo" ? 0 : (first === "exec" || first === "dlx") && second === "turbo" ? 1 : -1;
    if (viaTurbo >= 0) {
      const at = rest.indexOf("turbo");
      runner = "turbo";
      rest = rest.slice(at + 1);
    }
  }
  const args = rest[0] === "run" ? rest.slice(1) : rest;
  const { flags, positionals } = splitFlags(args, FILTER_FLAGS);
  if (runner === "turbo") {
    const tasks = positionals.filter((task) => ROOT_SCRIPTS.has(task));
    if (tasks.length === 0) return null;
    if (flags.some((flag) => flag === "--filter" || flag === "-F")) return null;
    return rule(
      `Blocked: \`turbo run ${tasks.join(" ")}\` without --filter runs every package at once (AGENTS.md "One heavy check at a time"): use \`pnpm --filter <package> ${tasks[0]}\`, or \`pnpm run ci\` for the whole gate.`,
    );
  }
  if (positionals.length !== 1 || !ROOT_SCRIPTS.has(positionals[0])) return null;
  const scoped = flags.some((flag) => FILTER_FLAGS.has(flag));
  if (scoped && !hasFlag(flags, "-r", "--recursive")) return null;
  return rule(
    `Blocked: root \`${runner} ${positionals[0]}\` runs every package at once (AGENTS.md "One heavy check at a time"): use \`pnpm --filter <package> ${positionals[0]}\`, or \`pnpm run ci\` for the whole gate.`,
  );
};

const CHECK_TOOLS = new Set(["vitest", "tsc"]);
const INFO_FLAGS = new Set(["--version", "-v", "--help", "-h"]);

/**
 * A `vitest` or `tsc` run started outside a package's `test` or `check-types`
 * script skips the heavy-check lock those scripts take through `heavy-lock`.
 */
const classifyDirectCheck = (tokens) => {
  const [program, ...rest] = tokens;
  let tool = null;
  if (CHECK_TOOLS.has(program.replace(/^.*\//, ""))) tool = program.replace(/^.*\//, "");
  else if (program === "npx" || program === "pnpx" || program === "bunx") {
    const [first] = splitFlags(rest).positionals;
    if (CHECK_TOOLS.has(first)) tool = first;
  } else if (program === "pnpm" || program === "npm" || program === "yarn") {
    const [first, second] = splitFlags(rest, FILTER_FLAGS).positionals;
    if (CHECK_TOOLS.has(first)) tool = first;
    else if ((first === "exec" || first === "dlx") && CHECK_TOOLS.has(second)) tool = second;
  }
  if (!tool || tokens.some((token) => INFO_FLAGS.has(token))) return null;
  const script = tool === "tsc" ? "check-types" : "test [files]";
  return rule(
    `Blocked: a direct \`${tool}\` run skips the shared heavy-check lock (AGENTS.md "One heavy check at a time"): use \`pnpm --filter <package> ${script}\`, which waits for the lock.`,
  );
};

/** Repository-root entries whose recursive removal destroys shared state. */
const RM_PROTECTED = new Set([
  ".git",
  ".agents",
  ".claude",
  ".husky",
  "node_modules",
  "apps",
  "packages",
  "tooling",
  "docs",
  "scripts",
]);
const LOCK_PATHS = new Set([".cache", ".cache/heavy-check.lock"]);

const classifyRm = (tokens, current, root) => {
  const { flags, positionals } = splitFlags(tokens.slice(1));
  const recursive = flags.some((flag) => /^-[a-zA-Z]*r/i.test(flag) || flag === "--recursive");
  if (!recursive) return null;
  for (const raw of positionals) {
    if (["/", "/*", "~", "~/", "$HOME"].includes(raw))
      return rule(
        `Blocked: \`rm -r ${raw}\` destroys shared state (AGENTS.md "Destructive state changes").`,
      );
    // A bare `*` removes everything in the directory the segment runs in.
    const within = relative(resolve(root), resolve(current, raw === "*" ? "." : raw)).replace(
      /\\/g,
      "/",
    );
    if (within.startsWith("..")) continue;
    if (LOCK_PATHS.has(within))
      return rule(
        `Blocked: \`rm -r ${raw}\` removes the heavy-check lock another agent may hold (AGENTS.md "One heavy check at a time"); heavy-lock takes over a dead owner's lock itself.`,
      );
    if (within === "" || raw === "*" || RM_PROTECTED.has(within) || within.endsWith("/.git"))
      return rule(
        `Blocked: \`rm -r ${raw}\` destroys shared repository state (AGENTS.md "Destructive state changes").`,
      );
  }
  return null;
};

/** The Git operations the push rule needs, bound to the directory the segment runs in. */
const repositoryAccess = (cwd, root) => {
  let top;
  return {
    inRepository: () => {
      top ??= git(cwd, ["rev-parse", "--show-toplevel"]);
      // git prints the top level with symlinks resolved, so a root reached through one must be too.
      return top !== null && realpathSync(top) === realpathSync(root);
    },
    resolve: (rev) => git(cwd, ["rev-parse", "--verify", "--quiet", `${rev}^{commit}`]),
    isGreen: (commit) => isGreen(root, commit),
  };
};

/**
 * Classify one Bash command. `exists`, `repo`, `schemaChanges` and `tracked` are
 * injected so the pathspec, push, generate and edit tests run without touching the
 * real working tree, repository or session ledger. A passing verdict lists in
 * `writes` the schema paths the command's generators will write for this session.
 */
export const classifyCommand = (command, options = {}) => {
  if (typeof command !== "string" || !command.trim()) return { blocked: false, writes: [] };
  const cwd = options.cwd ?? process.cwd();
  const root = options.root ?? repositoryRoot();
  const exists = options.exists ?? ((candidate) => existsSync(resolve(cwd, candidate)));
  const schemaChanges =
    options.schemaChanges ??
    (() => ({ dirty: dirtySchemaSources(root), writes: readWrites(root, options.session) }));
  const writes = [];
  const bodies = heredocBodies(command);
  // `cd packages/db && pnpm test` runs one package, so the root-script rule
  // only applies while the chain is still executing at the repository root.
  let current = resolve(cwd);
  for (const segment of segmentCommand(command)) {
    if (disablesHooks(segment)) return rule(`Blocked: HUSKY=0 ${BYPASS}.`);
    const opened = bodies.splice(0, heredocCount(segment));
    const tokens = tokenize(segment);
    const program = tokens[0];
    if (!program) continue;
    if (program === "cd") {
      current = resolve(current, tokens[1] ?? root);
      continue;
    }
    const repo = options.repo ?? repositoryAccess(current, root);
    let verdict =
      classifyDirectCheck(tokens) ??
      classifyMigrationRemoval(tokens, current, root) ??
      (program === "git"
        ? classifyGit(tokens, exists, repo)
        : ["pnpm", "turbo", "npm", "yarn", "npx", "pnpx", "bunx"].includes(program)
          ? current === resolve(root)
            ? classifyPackageRunner(tokens)
            : null
          : program === "rm"
            ? classifyRm(tokens, current, root)
            : null) ??
      classifyRewrite(
        tokens,
        opened,
        options.tracked ?? ((paths) => trackedPaths(root, current, paths)),
      );
    if (!verdict && runsMigrationGenerate(tokens)) {
      const { dirty, writes: recorded } = schemaChanges();
      verdict = classifyGenerate(dirty, new Set([...recorded, ...writes]));
    }
    if (verdict) return verdict;
    if (runsAuthGenerate(tokens)) writes.push(AUTH_SCHEMA);
  }
  return { blocked: false, writes };
};

const main = async () => {
  const payload = await readPayload();
  const command = payload?.tool_input?.command;
  const root = repositoryRoot();
  const verdict = classifyCommand(command, {
    cwd: payload?.cwd,
    root,
    session: payload?.session_id,
  });
  if (verdict.blocked)
    block(verdict.reason, {
      hook: "git-guard",
      session: payload?.session_id,
      // Heredoc bodies are file contents, not the command; the log keeps the command shape only.
      subject: stripHeredocBodies(String(command ?? "")).slice(0, 200),
    });
  if (payload?.session_id)
    for (const path of verdict.writes) {
      try {
        recordWrite(root, payload.session_id, path);
      } catch {
        // A missing entry only makes a later generate ask for the change to be attributed.
      }
    }
  pass();
};

if (isEntryPoint(import.meta.url)) await main();
