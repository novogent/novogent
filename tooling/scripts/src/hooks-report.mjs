import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { refusalLog } from "./hooks/hook-io.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const units = { m: 60_000, h: 3_600_000, d: 86_400_000 };

export function parseSince(text, now = Date.now()) {
  const match = /^(\d+)([mhd])$/.exec(text ?? "");
  if (!match) throw new Error(`--since expects <n>m, <n>h or <n>d, got ${text}`);
  return now - Number(match[1]) * units[match[2]];
}

export function readRefusals(root = repository) {
  const path = refusalLog(root);
  if (!existsSync(path)) return [];
  const entries = [];
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const entry = JSON.parse(line);
      if (entry && typeof entry === "object") entries.push(entry);
    } catch {
      // A torn line from a killed hook process is not a reason to lose the rest.
    }
  }
  return entries;
}

function count(entries, key) {
  const totals = new Map();
  for (const entry of entries) {
    const value = entry[key] ?? "(none)";
    totals.set(value, (totals.get(value) ?? 0) + 1);
  }
  return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function summarizeRefusals(entries, { since, last = 10 } = {}) {
  const window = since ? entries.filter((entry) => Date.parse(entry.at) >= since) : entries;
  return {
    total: window.length,
    sessions: new Set(window.map((entry) => entry.session)).size,
    byRule: count(window, "rule"),
    byHook: count(window, "hook"),
    last: window.slice(-last),
  };
}

function render(summary, root) {
  const lines = [
    `${summary.total} refusals across ${summary.sessions} sessions (${relative(root, refusalLog(root))})`,
  ];
  if (summary.total === 0) return lines.join("\n");
  lines.push("", "By rule:");
  for (const [rule, total] of summary.byRule) lines.push(`  ${String(total).padStart(4)}  ${rule}`);
  lines.push("", "By hook:");
  for (const [hook, total] of summary.byHook) lines.push(`  ${String(total).padStart(4)}  ${hook}`);
  lines.push("", `Last ${summary.last.length}:`);
  for (const entry of summary.last)
    lines.push(
      `  ${entry.at}  ${entry.hook}  ${entry.rule ?? "(no rule)"}  ${entry.subject ?? ""}`,
    );
  return lines.join("\n");
}

function main(args) {
  let json = false;
  let root = repository;
  let since;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--json") json = true;
    else if (argument === "--root" && args[index + 1]) root = resolve(args[(index += 1)]);
    else if (argument === "--since" && args[index + 1]) since = parseSince(args[(index += 1)]);
    else if (argument === "--help" && args.length === 1) {
      process.stdout.write(
        "Usage: pnpm hooks:report [--since <n>m|<n>h|<n>d] [--json] [--root PATH]\nCounts the refusals the Claude Code guards recorded locally (.cache/hooks/refusals.jsonl) by rule and hook.\n",
      );
      return;
    } else throw new Error(`Unknown or incomplete option: ${argument}`);
  }
  const summary = summarizeRefusals(readRefusals(root), { since });
  process.stdout.write(
    json ? `${JSON.stringify(summary, null, 2)}\n` : `${render(summary, root)}\n`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
