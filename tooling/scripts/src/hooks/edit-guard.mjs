/**
 * The file-edit rules of the PreToolUse(Bash) guard: a tracked file changes through the file-editing
 * tool, whose diff the session records, never through `sed -i`, `perl -i`, an inline interpreter
 * script, a redirect or `tee`. A script file run from the session scratchpad is not read.
 */
import { spawnSync } from "node:child_process";
import { relative, resolve } from "node:path";

const RULE = `AGENTS.md "Keep edits attributable to the request"`;
const INTERPRETER = /^(?:python[\d.]*|node|tsx|perl|ruby|bun|php)$/;
/** The flags after which an interpreter takes its program as the next word. */
const CODE_FLAGS = new Set(["-c", "-e", "-E", "--eval", "-p", "--print"]);
/** A write in a Python, JavaScript, Perl, Ruby or PHP program. */
const WRITES =
  /\.write_(?:text|bytes)\(|\bopen\([^)]*,\s*(?:mode\s*=\s*)?["'][^"']*[wax]|\bwrite(?:File|FileSync)\(|\bappendFile(?:Sync)?\(|\bFile\.write\(|\bfile_put_contents\(|\bopen\s*\([^)]*["']\+?>/;
const STRING = /(["'])((?:(?!\1)[^\\\n]){1,300})\1/g;
/** A heredoc opener; a `<<<` here-string has no body. */
const HEREDOC = /(?<!<)<<-?(?!<)\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/g;

/** The heredoc bodies of a command, in the order their openers appear. */
export const heredocBodies = (command) => {
  const bodies = [];
  let open = [];
  let lines = [];
  for (const line of command.split("\n")) {
    if (open.length > 0) {
      if (line.trim() === open[0]) {
        bodies.push(lines.join("\n"));
        lines = [];
        open = open.slice(1);
      } else lines.push(line);
      continue;
    }
    open = [...line.matchAll(HEREDOC)].map((match) => match[2]);
  }
  return bodies;
};

/** How many heredocs a segment opens. */
export const heredocCount = (segment) => [...segment.matchAll(HEREDOC)].length;

const program = (token) => token?.replace(/^.*\//, "") ?? "";

/** The files a segment rewrites with an in-place edit, `tee` or an inline script, and which; null for none. */
const rewrites = (tokens, bodies) => {
  const [first, ...rest] = tokens;
  const name = program(first);
  const flags = rest.filter((token) => token.startsWith("-"));
  const operands = rest.filter((token) => !token.startsWith("-"));
  if (
    (name === "sed" || name === "perl") &&
    flags.some((f) => /^-[a-zA-Z0-9]*i|^--in-place/.test(f))
  )
    return { how: `${name} -i`, paths: operands };
  if (name === "tee") return { how: "tee", paths: operands };
  if (INTERPRETER.test(name)) {
    const inline = rest.flatMap((token, at) => (CODE_FLAGS.has(rest[at - 1]) ? [token] : []));
    const code = [...inline, ...bodies].join("\n");
    if (code && WRITES.test(code))
      return {
        how: `an inline ${name} script`,
        paths: [...code.matchAll(STRING)].map((match) => match[2]),
      };
  }
  return null;
};

/** The targets of the segment's output redirects (`> file`, `>> file`, `>file`). */
const redirected = (tokens) =>
  tokens.flatMap((token, at) => {
    if (/^\d*>>?$/.test(token)) return tokens[at + 1] ? [tokens[at + 1]] : [];
    const glued = /^\d*>>?([^&>].*)$/.exec(token);
    return glued ? [glued[1]] : [];
  });

/**
 * The repository paths git tracks among `candidates`, each resolved against `cwd`; a candidate
 * holding a shell expansion is never one, because the guard cannot know where it points.
 */
export const trackedPaths = (root, cwd, candidates) => {
  const inside = candidates
    .filter((path) => path && !/[$`*?]/.test(path))
    .map((path) => relative(resolve(root), resolve(cwd, path)).replace(/\\/g, "/"))
    .filter((path) => path && !path.startsWith(".."));
  if (inside.length === 0) return [];
  const listed = spawnSync("git", ["ls-files", "-z", "--", ...inside], {
    cwd: root,
    encoding: "utf8",
  });
  if (listed.status !== 0) return [];
  const known = new Set(listed.stdout.split("\0"));
  return inside.filter((path) => known.has(path));
};

/**
 * Refuses a segment that rewrites a tracked file from the shell. `bodies` are the heredoc bodies
 * the segment opens; `tracked(paths)` answers, in their order, which paths git tracks.
 */
export const classifyRewrite = (tokens, bodies, tracked) => {
  const found = rewrites(tokens, bodies);
  const targets = [...(found?.paths ?? []), ...redirected(tokens)];
  if (targets.length === 0) return null;
  const [hit] = tracked(targets);
  if (!hit) return null;
  return {
    blocked: true,
    reason: `Blocked: ${found?.how ?? "a shell redirect"} rewrites the tracked file \`${hit}\`, an edit no file tool records (${RULE}): change it with the file-editing tool (Edit, or Write for a whole file); a change across many files runs a script file from the session scratchpad whose anchor matches once per target.`,
  };
};
