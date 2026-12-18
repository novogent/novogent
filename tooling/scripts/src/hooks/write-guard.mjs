#!/usr/bin/env node
/**
 * PreToolUse(Edit|Write|MultiEdit|NotebookEdit) guard for artifacts that have an
 * owning generator. Hand-editing them produces output the generator overwrites,
 * or state (secrets, lockfile, migrations) that the repository cannot verify.
 * It also refuses project knowledge written to a host's own memory directory.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { block, isEntryPoint, pass, readPayload, repositoryRoot } from "./hook-io.mjs";

const GENERATE = 'AGENTS.md "Generate through the owning tool"';

const RULES = [
  {
    test: (path) => /(^|\/)routeTree\.gen\.ts$/.test(path),
    reason: `a generated route tree; the TanStack Router plugin writes it from \`apps/web/src/routes\` during dev and build (${GENERATE})`,
  },
  {
    test: (path) => path.startsWith("packages/db/src/migrations/"),
    reason: `a generated migration; change the schema under \`packages/db/src/schema\` and run \`pnpm db:generate\`, then review the SQL (${GENERATE})`,
  },
  {
    test: (path) => path === "packages/db/src/schema/auth.ts",
    reason: `the better-auth schema; change the plugins in \`packages/auth\` and run \`pnpm auth:generate\`, then review the diff (${GENERATE})`,
  },
  {
    test: (path) => path === "pnpm-lock.yaml",
    reason: `a lockfile; update it through the package manager, never by hand (${GENERATE})`,
  },
  {
    test: (path) => path.startsWith("docs/memory/") && path !== "docs/memory/README.md",
    reason:
      'a shared-memory entry; write it through `pnpm ctx remember`, which owns the entry format and index (AGENTS.md "Memory entries or pattern exemplars")',
  },
  {
    test: (path) => /(^|\/)\.env($|\.)/.test(path) && !/(^|\/)\.env\.schema$/.test(path),
    reason:
      'an environment file holding live credentials; the maintainer enters real values, and `.env.schema` is the committed surface (AGENTS.md "Keep credentials and personal data out")',
  },
  {
    // One CLAUDE.md in or above the working directory silently stops Claude Code reading AGENTS.md.
    test: (path) => /(^|\/)(CLAUDE\.md|CLAUDE\.local\.md|GEMINI\.md)$/.test(path),
    reason:
      'a host-specific instruction alias; every harness reads AGENTS.md, and a CLAUDE.md anywhere shadows it for Claude Code (AGENTS.md "Verify facts against their owners")',
  },
  {
    test: (path) => path === ".mcp.json",
    reason:
      'an MCP server configuration; it decides which servers and credentials every session loads, so the maintainer owns it (AGENTS.md "Keep credentials and personal data out")',
  },
];

/** `@generateTsTypes(path=./src/env.ts, ...)` in a varlock `.env.schema` names the module varlock writes. */
const VARLOCK_OUTPUT = /^#\s*@generateTsTypes\(\s*path=([^,\s)]+)/gm;

/**
 * Whether a varlock `.env.schema` between the file and the repository root
 * declares it as its generated module. Read from the schema rather than a
 * fixed list, because each app and package names its own output path.
 */
export const isVarlockOutput = (path, root) => {
  if (typeof path !== "string" || !path || path.startsWith("../")) return false;
  const target = resolve(root, path);
  for (let directory = dirname(target); ; directory = dirname(directory)) {
    const schema = join(directory, ".env.schema");
    if (existsSync(schema)) {
      let text;
      try {
        text = readFileSync(schema, "utf8");
      } catch {
        text = "";
      }
      for (const match of text.matchAll(VARLOCK_OUTPUT))
        if (resolve(directory, match[1]) === target) return true;
    }
    if (directory === root || directory === dirname(directory)) return false;
  }
};

/** `path` is repository-relative with forward slashes; `root` enables the varlock lookup. */
export const classifyPath = (path, root) => {
  if (typeof path !== "string" || !path) return { blocked: false };
  const normalized = path.replace(/\\/g, "/").replace(/^\.\//, "");
  for (const { test, reason } of RULES)
    if (test(normalized)) return { blocked: true, reason: `Blocked: ${normalized} is ${reason}.` };
  if (root && isVarlockOutput(normalized, root))
    return {
      blocked: true,
      reason: `Blocked: ${normalized} is a varlock environment module; change the \`.env.schema\` beside it and run \`pnpm env:generate\` (${GENERATE}).`,
    };
  return { blocked: false };
};

export const toRepositoryRelative = (candidate, cwd, root) => {
  if (typeof candidate !== "string" || !candidate) return undefined;
  const absolute = isAbsolute(candidate) ? candidate : resolve(cwd ?? root, candidate);
  return relative(root, absolute).replace(/\\/g, "/");
};

/** An entry in a Claude Code project memory directory, other than its index. */
const HOST_MEMORY_ENTRY = /(^|\/)\.claude\/projects\/[^/]+\/memory\/(?!MEMORY\.md$)[^/]+\.md$/;
/** Entry types that hold project knowledge rather than who the user is. */
const PROJECT_ENTRY_TYPE = /^\s*type:\s*["']?(project|feedback|reference)\b/m;

const readExisting = (path) => {
  try {
    return existsSync(path) ? readFileSync(path, "utf8") : undefined;
  } catch {
    return undefined;
  }
};

/**
 * A host's memory directory stays on one machine, so project knowledge written
 * only there is lost to every other device and agent. A `user` entry and the
 * index pass; an edit is judged by the entry it changes as well as its text.
 */
export const classifyHostMemory = (target, input = {}) => {
  if (typeof target !== "string") return { blocked: false };
  const path = target.replace(/\\/g, "/");
  if (!HOST_MEMORY_ENTRY.test(path)) return { blocked: false };
  const edits = Array.isArray(input.edits) ? input.edits : [];
  const texts = [
    input.content,
    input.new_string,
    ...edits.map((edit) => edit?.new_string),
    typeof input.content === "string" ? undefined : readExisting(target),
  ];
  if (!texts.some((text) => typeof text === "string" && PROJECT_ENTRY_TYPE.test(text)))
    return { blocked: false };
  return {
    blocked: true,
    reason: `Blocked: ${path} is a host memory entry holding project knowledge, which stays on this machine; record the fact at its owner (a guard, comment, test, skill reference, decision or AGENTS.md) or through \`pnpm ctx remember\` (AGENTS.md "Project knowledge lives in the repository").`,
  };
};

export const classifyToolInput = (payload, root = repositoryRoot()) => {
  const input = payload?.tool_input ?? {};
  const target = input.file_path ?? input.notebook_path ?? input.path;
  const hostMemory = classifyHostMemory(target, input);
  if (hostMemory.blocked) return hostMemory;
  const path = toRepositoryRelative(target, payload?.cwd, root);
  // Other targets outside the repository are not this guard's concern.
  if (!path || path.startsWith("../")) return { blocked: false };
  return classifyPath(path, root);
};

const main = async () => {
  const payload = await readPayload();
  const verdict = classifyToolInput(payload);
  if (verdict.blocked)
    block(verdict.reason, {
      hook: "write-guard",
      session: payload?.session_id,
      subject: String(
        payload?.tool_input?.file_path ??
          payload?.tool_input?.notebook_path ??
          payload?.tool_input?.path ??
          "",
      ).slice(0, 200),
    });
  pass();
};

if (isEntryPoint(import.meta.url)) await main();
