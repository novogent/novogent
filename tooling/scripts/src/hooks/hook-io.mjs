/**
 * Shared I/O for Claude Code hooks: read the event payload from stdin, emit a
 * blocking reason, and locate the repository root.
 *
 * Contract (code.claude.com/docs/en/hooks): exit 0 passes, exit 2 blocks and
 * shows stderr to the model, any other code is a non-blocking error.
 */
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const hooksDirectory = dirname(fileURLToPath(import.meta.url));

/** The checkout root: Claude Code's project directory, else four levels above this file. */
export const repositoryRoot = () => {
  const configured = process.env.CLAUDE_PROJECT_DIR;
  return configured ? resolve(configured) : resolve(hooksDirectory, "../../../..");
};

/**
 * Read the JSON event payload. A hook that cannot parse its own input must not
 * block the session, so an unreadable payload resolves to an empty object.
 */
export const readPayload = async (stream = process.stdin) => {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return {};
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
};

/** The rule title a refusal cites (the file name followed by a quoted title), or null when it cites none. */
export const ruleOf = (reason) => /AGENTS\.md "([^"\n]+)"/.exec(reason ?? "")?.[1] ?? null;

export const refusalLog = (root = repositoryRoot()) => join(root, ".cache/hooks/refusals.jsonl");

/**
 * Append one refusal to the local telemetry log. Only a real session's refusal
 * is recorded: hook payloads carry `session_id`, test fixtures do not, and a
 * refusal without a session is not evidence about any agent's behavior.
 * Telemetry never changes a verdict, so every failure here is swallowed.
 */
export const recordRefusal = (entry, root = repositoryRoot()) => {
  if (!entry?.session) return false;
  try {
    const path = refusalLog(root);
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
    return true;
  } catch {
    return false;
  }
};

/**
 * Refuse the tool call. `details` ({ hook, session, subject }) records the
 * refusal for `pnpm hooks:report`; the rule is read from the reason's citation.
 */
export const block = (reason, details) => {
  if (details) recordRefusal({ rule: ruleOf(reason), ...details, reason }, details.root);
  process.stderr.write(`${reason}\n`);
  process.exit(2);
};

export const pass = () => process.exit(0);

/** True when this module file is the process entry point. */
export const isEntryPoint = (metaUrl) =>
  process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(fileURLToPath(metaUrl));
