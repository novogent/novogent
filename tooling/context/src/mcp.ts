import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { z } from "zod";

import {
  adrCommand,
  calleesCommand,
  callersCommand,
  checkCommand,
  consumersCommand,
  findCommand,
  impactCommand,
  patternCommand,
  twinsCommand,
  recallCommand,
  rememberCommand,
  removeMemoryCommand,
  statsCommand,
  symbolCommand,
  tableCommand,
  unitCommand,
  verifyMemoryCommand,
  type CommandContext,
  type CommandResult,
} from "./commands";
import { buildIndex } from "./index/build";
import { MEMORY_TYPES } from "./memory/store";
import { HIT_KINDS } from "./query/search";

/** stdout carries the JSON-RPC framing, so every diagnostic goes to stderr. */
const log = (message: string): void => {
  process.stderr.write(`ctx-mcp: ${message}\n`);
};

const REBUILD_AFTER_MS = 5_000;

export interface IndexProvider {
  get: () => Promise<CommandContext>;
}

/**
 * Incremental rebuilds take under a second, so the server refreshes lazily on a
 * tool call instead of watching the tree. It never builds fresh: a full rebuild
 * would block the transport for minutes.
 */
export const createIndexProvider = (): IndexProvider => {
  let current: CommandContext | undefined;
  let builtAt = 0;
  let inFlight: Promise<CommandContext> | undefined;

  const build = async (): Promise<CommandContext> => {
    const { index, stats } = await buildIndex({});
    current = { index, stats };
    builtAt = Date.now();
    log(`index ready in ${stats.durationMs} ms (${stats.files} files)`);
    return current;
  };

  return {
    get: async () => {
      if (current && Date.now() - builtAt < REBUILD_AFTER_MS) return current;
      inFlight ??= build().finally(() => {
        inFlight = undefined;
      });
      return inFlight;
    },
  };
};

const formatInput = {
  format: z
    .enum(["text", "json"])
    .optional()
    .describe("text (default) for the rendering, json for the raw records"),
};

type Format = "text" | "json" | undefined;

type ToolResult = CallToolResult;

const text = (body: string, isError = false): ToolResult => ({
  content: [{ type: "text", text: body }],
  ...(isError ? { isError: true } : {}),
});

const render = (result: CommandResult, format: Format, errorOnMiss: boolean): ToolResult =>
  text(
    format === "json" ? JSON.stringify(result.data, null, 2) : result.text,
    errorOnMiss && !result.ok,
  );

export const createServer = (provider: IndexProvider): McpServer => {
  const server = new McpServer(
    { name: "novogent-ctx", version: "0.1.0" },
    {
      instructions:
        "Live knowledge index of the Novogent repository, derived from the checkout on every call. Prefer these tools over grepping: they return the current units, exports, consumers, callers, tables, oRPC procedures and recorded traps for an owner. Call the relevant tool before editing the thing it describes.",
    },
  );

  /** Every tool body: refresh the index, run the command, turn a throw into isError. */
  const run = async (
    name: string,
    format: Format,
    produce: (ctx: CommandContext) => CommandResult,
    errorOnMiss = true,
  ): Promise<ToolResult> => {
    try {
      return render(produce(await provider.get()), format, errorOnMiss);
    } catch (error) {
      log(`${name} failed: ${String(error)}`);
      return text(error instanceof Error ? error.message : String(error), true);
    }
  };

  /** Memory tools read and write docs/memory directly and need no index. */
  const runDirect = (name: string, format: Format, produce: () => CommandResult): ToolResult => {
    try {
      return render(produce(), format, true);
    } catch (error) {
      log(`${name} failed: ${String(error)}`);
      return text(error instanceof Error ? error.message : String(error), true);
    }
  };

  server.registerTool(
    "ctx_table",
    {
      title: "Database table",
      description:
        "Before editing, querying or migrating a database table, call this for its current SQLite columns, types, defaults, indexes, foreign keys, writers and readers. Takes the database table name or the Drizzle export. Never infer a column set from one file.",
      inputSchema: {
        name: z.string().describe("Table name or Drizzle export, e.g. session"),
        ...formatInput,
      },
    },
    (args) => run("ctx_table", args.format, (ctx) => tableCommand(ctx, args.name)),
  );

  server.registerTool(
    "ctx_unit",
    {
      title: "Workspace unit",
      description:
        "Before changing a workspace app, package or tooling unit, call this for its dependencies, dependents, entry points, tsconfig paths, scripts, tables and oRPC procedures. Takes a package name (@novogent/hermes), a short name (hermes) or a directory (apps/web).",
      inputSchema: {
        id: z.string().describe("Package name, short name or directory"),
        ...formatInput,
      },
    },
    (args) => run("ctx_unit", args.format, (ctx) => unitCommand(ctx, args.id)),
  );

  server.registerTool(
    "ctx_symbol",
    {
      title: "Exported symbol",
      description:
        "Call this to locate an exported symbol's definition, doc comment, entry points and consumers before changing or removing it. Names are case-sensitive. One failed text search does not establish non-use; this does.",
      inputSchema: {
        name: z.string().describe("Exported symbol name, case-sensitive"),
        ...formatInput,
      },
    },
    (args) => run("ctx_symbol", args.format, (ctx) => symbolCommand(ctx, args.name)),
  );

  server.registerTool(
    "ctx_consumers",
    {
      title: "Consumers of a contract",
      description:
        "Before changing a shared contract, call this to enumerate who imports a symbol or a file, or writes a table; for an oRPC procedure path (bots.list) it returns the input and output schemas and the client lines that call it. Accepts a symbol name, a repository file path (every export), `path#name` (one export), a table name, or a procedure path.",
      inputSchema: {
        target: z.string().describe("Symbol, file path, path#name, table name or procedure path"),
        ...formatInput,
      },
    },
    (args) => run("ctx_consumers", args.format, (ctx) => consumersCommand(ctx, args.target)),
  );

  server.registerTool(
    "ctx_find",
    {
      title: "Search the index",
      description:
        "Call this when you know what a thing does but not its exact name: ranked lexical search over exported symbols with their doc summaries, tables, oRPC procedures (kind route), units, patterns and decisions. Follow up on a hit with the query its kind names. Lexical only: a word the source never uses is not found.",
      inputSchema: {
        query: z.string().describe("Words, e.g. 'bot chat'"),
        kinds: z.array(z.enum(HIT_KINDS)).optional().describe("Restrict to these kinds"),
        limit: z.number().int().positive().optional().describe("Default 20"),
        ...formatInput,
      },
    },
    (args) =>
      run("ctx_find", args.format, (ctx) =>
        findCommand(ctx, args.query, { kinds: args.kinds, limit: args.limit }),
      ),
  );

  server.registerTool(
    "ctx_impact",
    {
      title: "Change impact",
      description:
        "Call this before committing or choosing which checks to run: maps changed lines to top-level declarations, follows their callers, and returns the packages to typecheck and the test files to run. Takes repository paths (whole files), staged: true, or since: <git ref>; with none it reads every uncommitted change, other contributors' included.",
      inputSchema: {
        paths: z
          .array(z.string())
          .optional()
          .describe("Repository-relative files treated as wholly changed"),
        staged: z.boolean().optional().describe("Use the staged diff"),
        since: z.string().optional().describe("Git ref; diff from it to the working tree"),
        depth: z
          .number()
          .int()
          .positive()
          .optional()
          .describe("Caller levels to follow, default 3"),
        ...formatInput,
      },
    },
    (args) =>
      run("ctx_impact", args.format, (ctx) =>
        impactCommand(
          ctx,
          args.paths?.length
            ? { kind: "paths", paths: args.paths }
            : args.staged
              ? { kind: "staged" }
              : args.since
                ? { kind: "since", ref: args.since }
                : { kind: "worktree" },
          { depth: args.depth },
        ),
      ),
  );

  server.registerTool(
    "ctx_twins",
    {
      title: "Duplicated definitions",
      description:
        "Call this before writing a small helper, constant or schema that other units may already define, or when consolidating owners: lists exported names defined near-identically in several workspace units, including copies too small for the exact-clone gate.",
      inputSchema: {
        similarity: z
          .number()
          .gt(0)
          .max(1)
          .optional()
          .describe("Minimum body similarity, default 0.8"),
        ...formatInput,
      },
    },
    (args) =>
      run("ctx_twins", args.format, (ctx) => twinsCommand(ctx, { similarity: args.similarity })),
  );

  const callTarget = z
    .string()
    .describe(
      "Declaration name (case-sensitive), Name.member for one invoked member (HermesHub.fromEnv), or path#name for one declaration, including an unexported one",
    );

  server.registerTool(
    "ctx_callers",
    {
      title: "Callers of a declaration",
      description:
        "Before changing a function's signature or behavior, call this for the top-level declarations that call, render (JSX) or reference it, resolved through imports and barrels. A bare member name (fromEnv) matches every holder it is invoked on. Syntactic: method calls on local values, registry lookups and dynamic imports are not followed, so an empty result is not proof of non-use.",
      inputSchema: { target: callTarget, ...formatInput },
    },
    (args) => run("ctx_callers", args.format, (ctx) => callersCommand(ctx, args.target)),
  );

  server.registerTool(
    "ctx_callees",
    {
      title: "Callees of a declaration",
      description:
        "Call this to see what a declaration calls, renders or references, with each target resolved to its defining file or package, before tracing a flow by reading files.",
      inputSchema: { target: callTarget, ...formatInput },
    },
    (args) => run("ctx_callees", args.format, (ctx) => calleesCommand(ctx, args.target)),
  );

  server.registerTool(
    "ctx_pattern",
    {
      title: "Curated exemplar",
      description:
        "Call this before writing a new construction (router, gateway call, client reducer, catalog key) to get the blessed exemplar and its rules instead of copying the nearest neighbour. With no argument it lists every pattern; with a repository path it lists the patterns that apply there.",
      inputSchema: {
        idOrPath: z
          .string()
          .optional()
          .describe("Pattern id, or a repository path; omit to list all"),
        ...formatInput,
      },
    },
    (args) => run("ctx_pattern", args.format, (ctx) => patternCommand(ctx, args.idOrPath)),
  );

  server.registerTool(
    "ctx_adr",
    {
      title: "Architecture decision",
      description:
        "Call this to find the architecture decision governing a topic, with its status and the references that link it, before proposing or implementing something a decision may already settle. Takes an id (40, ADR-040) or words.",
      inputSchema: {
        query: z.string().describe("Decision id or words to search for"),
        ...formatInput,
      },
    },
    (args) => run("ctx_adr", args.format, (ctx) => adrCommand(ctx, args.query)),
  );

  server.registerTool(
    "ctx_check",
    {
      title: "Validate patterns and memory",
      description:
        "Call this after editing patterns.yaml or a memory entry to validate that exemplars still resolve and entries are well-formed with live links. Set stale to also warn about entries whose linked files changed after they were verified.",
      inputSchema: {
        stale: z
          .boolean()
          .optional()
          .describe("Warn about entries whose linked files changed since verification"),
        ...formatInput,
      },
    },
    // A nonzero error count is this tool's answer, not a failed call.
    (args) =>
      run("ctx_check", args.format, (ctx) => checkCommand(ctx, { stale: args.stale }), false),
  );

  server.registerTool(
    "ctx_stats",
    {
      title: "Index summary",
      description:
        "Call this to confirm the knowledge index is live and see its coverage: units, files, tables, procedures, patterns, decisions, references of the Novogent skill and memory entries.",
      inputSchema: { ...formatInput },
    },
    (args) => run("ctx_stats", args.format, statsCommand, false),
  );

  server.registerTool(
    "ctx_recall",
    {
      title: "Recorded traps",
      description:
        "Call this before working in an unfamiliar area to read the shared memory entries scoped to a path or topic: traps, invariants and decisions that the source code alone does not show.",
      inputSchema: {
        pathOrTopic: z.string().describe("Repository path or topic words"),
        ...formatInput,
      },
    },
    (args) => runDirect("ctx_recall", args.format, () => recallCommand(args.pathOrTopic)),
  );

  server.registerTool(
    "ctx_remember",
    {
      title: "Record a memory entry",
      description:
        "Record a non-derivable fact the next contributor would otherwise rediscover the hard way: a trap, an invariant or a decision. Anything readable from the code belongs in the code, not here. Refuses an existing id unless force is set.",
      inputSchema: {
        id: z.string().describe("Slug used as the entry filename"),
        type: z.enum(MEMORY_TYPES).describe("Entry type"),
        scope: z
          .array(z.string())
          .describe("Paths, globs or @novogent/* packages the fact governs"),
        title: z.string().describe("One-line title"),
        fact: z.string().describe("What is true"),
        why: z.string().describe("Why it is true, or what it cost to learn"),
        apply: z.string().describe("What to do about it next time"),
        links: z.array(z.string()).optional().describe("Related paths or ids"),
        tags: z.array(z.string()).optional(),
        force: z.boolean().optional().describe("Overwrite an existing entry with this id"),
        ...formatInput,
      },
    },
    (args) =>
      runDirect("ctx_remember", args.format, () =>
        rememberCommand(
          {
            id: args.id,
            type: args.type,
            scope: args.scope,
            title: args.title,
            fact: args.fact,
            why: args.why,
            apply: args.apply,
            links: args.links,
            tags: args.tags,
          },
          { force: args.force },
        ),
      ),
  );

  server.registerTool(
    "ctx_verify",
    {
      title: "Memory: re-verify",
      description:
        "Call this after confirming a memory entry still holds against the current code; it stamps today's verification date.",
      inputSchema: {
        id: z.string().describe("Memory entry id"),
        ...formatInput,
      },
    },
    (args) => runDirect("ctx_verify", args.format, () => verifyMemoryCommand(args.id)),
  );

  server.registerTool(
    "ctx_retire",
    {
      title: "Memory: retire",
      description:
        "Call this when a memory entry's fact no longer holds; it deletes the entry and refuses while another file still links it.",
      inputSchema: {
        id: z.string().describe("Memory entry id"),
        ...formatInput,
      },
    },
    (args) => runDirect("ctx_retire", args.format, () => removeMemoryCommand(args.id)),
  );

  server.registerTool(
    "ctx_promote",
    {
      title: "Memory: promote",
      description:
        "Call this after writing a memory entry's fact into its owner (a guard, code comment, test, reference, decision or AGENTS.md); it deletes the entry and refuses while another file still links it.",
      inputSchema: {
        id: z.string().describe("Memory entry id"),
        to: z.array(z.string()).min(1).describe("Repository paths that now hold the fact"),
        ...formatInput,
      },
    },
    (args) => runDirect("ctx_promote", args.format, () => removeMemoryCommand(args.id, args.to)),
  );

  return server;
};

const main = async (): Promise<void> => {
  const provider = createIndexProvider();
  const server = createServer(provider);
  await provider.get();
  await server.connect(new StdioServerTransport());
  log("listening on stdio");
};

// Importing this module must not seize stdio: tests link the server to an
// in-memory transport instead, so only the direct entry point starts main.
const entry = process.argv[1] ? resolve(process.argv[1]) : "";
if (entry === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    log(`fatal: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
    process.exit(1);
  });
}
