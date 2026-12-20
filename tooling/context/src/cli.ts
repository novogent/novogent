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
import { MEMORY_TYPES, type MemoryType } from "./memory/store";
import type { ChangeSource } from "./query/impact";
import { HIT_KINDS, type HitKind } from "./query/search";

const USAGE = `ctx: Novogent repository knowledge

  ctx find <words> [--kind symbol,table,…] [--limit n]  ranked search over names, doc summaries and paths
  ctx table <name|symbol>             columns, types, defaults, indexes, foreign keys, writers, readers
  ctx unit <package|dir>              deps, dependents, entry points, scripts, tables, procedures (alias: package)
  ctx symbol <ExportedName>           definition, doc, entry points, consumers
  ctx consumers <symbol|file|table|procedure>  who imports or writes it; a procedure path shows its client call sites
  ctx callers <name|Name.member|path#name>  which declarations call, render or reference it
  ctx callees <name|path#name>        what a declaration calls, renders or references
  ctx impact [paths… | --staged | --since <ref>] [--depth n]  changed declarations, callers, packages and tests to check
  ctx twins [--similarity 0.8]        exported names defined near-identically in several units
  ctx pattern [id|path]               curated exemplar for a construction, or patterns that apply to a path
  ctx adr <id|words>                  decision lookup with its owning reference
  ctx recall <path|topic>             memory entries scoped to a path or topic
  ctx remember --id <slug> --type <${MEMORY_TYPES.join("|")}> --scope <glob,...> --title "…" --fact "…" --why "…" --apply "…" [--links a,b] [--tags a,b] [--force]
  ctx verify <id>                     stamp today's date on an entry confirmed against the checkout
  ctx promote <id> --to <path,...>    delete an entry whose fact now lives in those owners
  ctx retire <id>                     delete an entry whose fact no longer holds
  ctx build [--fresh] [--skip-schema]  rebuild the index (queries refresh it incrementally anyway)
  ctx check [--stale]                  validate patterns and memory; nonzero on errors
  ctx stats                            index summary

  --json on any query prints the underlying records.`;

interface Args {
  command?: string;
  positional: string[];
  flags: Record<string, string | boolean>;
}

const parseArgs = (argv: string[]): Args => {
  const [command, ...rest] = argv;
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i] ?? "";
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = rest[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(token);
    }
  }
  return { command, positional, flags };
};

const flagString = (flags: Args["flags"], key: string): string | undefined =>
  typeof flags[key] === "string" ? (flags[key] as string) : undefined;

const flagList = (flags: Args["flags"], key: string): string[] =>
  (flagString(flags, key) ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

const print = (text: string): void => {
  process.stdout.write(`${text}\n`);
};

const usageError = (message: string): number => {
  print(message);
  return 2;
};

/** Commands whose `--json` prints the records instead of the rendering. */
const emit = (result: CommandResult, json: boolean): number => {
  print(json ? JSON.stringify(result.data, null, 2) : result.text);
  return result.ok ? 0 : 1;
};

const main = async (): Promise<number> => {
  const args = parseArgs(process.argv.slice(2));
  const json = args.flags.json === true;
  const command = args.command;
  if (!command || command === "help" || command === "--help") {
    print(USAGE);
    return 0;
  }

  if (command === "remember") {
    const type = flagString(args.flags, "type") as MemoryType | undefined;
    const input = {
      id: flagString(args.flags, "id") ?? "",
      type: type ?? ("trap" as MemoryType),
      scope: flagList(args.flags, "scope"),
      title: flagString(args.flags, "title") ?? "",
      fact: flagString(args.flags, "fact") ?? "",
      why: flagString(args.flags, "why") ?? "",
      apply: flagString(args.flags, "apply") ?? "",
      links: flagList(args.flags, "links"),
      tags: flagList(args.flags, "tags"),
    };
    if (!type || !input.id || !input.title || !input.fact || !input.why || !input.apply) {
      print("remember needs --id --type --scope --title --fact --why --apply");
      return 2;
    }
    const written = rememberCommand(input, {
      force: args.flags.force === true,
    });
    print(written.text);
    return written.ok ? 0 : 1;
  }

  if (command === "verify" || command === "retire" || command === "promote") {
    const id = args.positional[0];
    if (!id) {
      print(`${command} needs a memory id`);
      return 2;
    }
    if (command === "verify") return emit(verifyMemoryCommand(id), json);
    const to = flagList(args.flags, "to");
    if (command === "promote" && !to.length)
      return usageError("promote needs --to <path,...> naming the owners that now hold the fact");
    return emit(removeMemoryCommand(id, to), json);
  }

  if (command === "recall") {
    const query = args.positional.join(" ");
    if (!query) return usageError("recall needs a path or topic");
    return emit(recallCommand(query), json);
  }

  const quiet = json || command !== "build";
  const { index, stats } = await buildIndex({
    fresh: args.flags.fresh === true,
    skipSchema: args.flags["skip-schema"] === true,
    log: quiet ? undefined : (message) => process.stderr.write(`  ${message}\n`),
  });
  const ctx: CommandContext = { index, stats };

  switch (command) {
    case "build": {
      print(
        `index: ${stats.files} files (${stats.parsed} parsed), ${index.tables.length} tables from ${stats.schemaEntries} schema entries (${stats.schemaImported} imported), ${Object.keys(index.units).length} units, ${stats.durationMs} ms`,
      );
      for (const unit of Object.values(index.units))
        if (unit.schemaError) print(`  WARNING ${unit.name}: ${unit.schemaError}`);
      return 0;
    }
    case "stats":
      return emit(statsCommand(ctx), json);
    case "check":
      return emit(checkCommand(ctx, { stale: args.flags.stale === true }), json);
    case "table": {
      const query = args.positional[0];
      if (!query) return usageError("table needs a name");
      return emit(tableCommand(ctx, query), json);
    }
    case "package":
    case "unit": {
      const query = args.positional[0];
      if (!query) return usageError("unit needs a package name or directory");
      return emit(unitCommand(ctx, query), json);
    }
    case "symbol": {
      const name = args.positional[0];
      if (!name) return usageError("symbol needs an exported name");
      return emit(symbolCommand(ctx, name), json);
    }
    case "consumers": {
      const query = args.positional[0];
      if (!query) return usageError("consumers needs a symbol, file, table or procedure path");
      return emit(consumersCommand(ctx, query), json);
    }
    case "callers":
    case "callees": {
      const target = args.positional[0];
      if (!target) return usageError(`${command} needs a name or path#name`);
      return emit(
        command === "callers" ? callersCommand(ctx, target) : calleesCommand(ctx, target),
        json,
      );
    }
    case "impact": {
      const since = flagString(args.flags, "since");
      const staged = args.flags.staged === true;
      if ([since, staged || undefined, args.positional[0]].filter(Boolean).length > 1)
        return usageError("impact takes paths, --staged or --since <ref>, not several");
      const source: ChangeSource = args.positional.length
        ? { kind: "paths", paths: args.positional }
        : staged
          ? { kind: "staged" }
          : since
            ? { kind: "since", ref: since }
            : { kind: "worktree" };
      const depth = Number(flagString(args.flags, "depth") ?? 3);
      return emit(
        impactCommand(ctx, source, {
          depth: Number.isInteger(depth) && depth > 0 ? depth : 3,
        }),
        json,
      );
    }
    case "twins": {
      const similarity = Number(flagString(args.flags, "similarity") ?? 0.8);
      if (!(similarity > 0 && similarity <= 1))
        return usageError("twins --similarity takes a number in (0, 1]");
      return emit(twinsCommand(ctx, { similarity }), json);
    }
    case "find": {
      const query = args.positional.join(" ");
      if (!query) return usageError("find needs words to search for");
      const kinds = flagList(args.flags, "kind");
      const unknown = kinds.filter((kind) => !(HIT_KINDS as readonly string[]).includes(kind));
      if (unknown.length)
        return usageError(`unknown kind ${unknown.join(", ")}; use ${HIT_KINDS.join(", ")}`);
      const limit = Number(flagString(args.flags, "limit") ?? 20);
      return emit(
        findCommand(ctx, query, {
          limit: Number.isInteger(limit) && limit > 0 ? limit : 20,
          kinds: kinds as HitKind[],
        }),
        json,
      );
    }
    case "pattern":
      return emit(patternCommand(ctx, args.positional[0]), json);
    case "adr": {
      const query = args.positional.join(" ");
      if (!query) return usageError("adr needs an id or words");
      return emit(adrCommand(ctx, query), json);
    }
    default:
      print(`unknown command "${command}"\n\n${USAGE}`);
      return 2;
  }
};

main().then(
  (code) => process.exit(code),
  (error) => {
    process.stderr.write(
      `ctx failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
    );
    process.exit(1);
  },
);
