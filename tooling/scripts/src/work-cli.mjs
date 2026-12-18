#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { checkIndex } from "./work-index.mjs";
import { changeRecord, createRecord, getRecord, queryRecords } from "./work-engine.mjs";
import { assertId, fail, PRIORITIES, STATUSES } from "./work-schema.mjs";
import { inspectLock, readBoundedFile } from "./work-store.mjs";

export const runWorkCli = (args = process.argv.slice(2)) => {
  const [command, ...rest] = args;
  if (!command || ["--help", "-h", "help"].includes(command)) {
    if (rest.length) fail("INVALID_ARGUMENTS", "Use pnpm work --help without extra arguments.");
    process.stdout.write(HELP);
    return;
  }
  const allowed = COMMAND_OPTIONS[command];
  if (!allowed) fail("UNKNOWN_COMMAND", `Unknown work command: ${command}. Use pnpm work --help.`);
  const { values, tokens } = parseArgs({
    args: rest,
    options: Object.fromEntries([...allowed, "help", "json"].map((key) => [key, OPTIONS[key]])),
    strict: true,
    allowPositionals: false,
    tokens: true,
  });
  for (const name of new Set(
    tokens.filter((token) => token.kind === "option").map((token) => token.name),
  )) {
    if (
      name !== "depends-on" &&
      tokens.filter((token) => token.kind === "option" && token.name === name).length > 1
    )
      fail("DUPLICATE_OPTION", `Provide --${name} only once.`);
  }
  if (values.help) {
    process.stdout.write(HELP);
    return;
  }
  if (values.kind && !["task", "plan"].includes(values.kind))
    fail("INVALID_KIND", "Kind must be task or plan.");
  if (values.status && !STATUSES.includes(values.status))
    fail("INVALID_STATUS", `Status must be ${STATUSES.join(", ")}.`);
  if (values.priority && !PRIORITIES.includes(values.priority))
    fail("INVALID_PRIORITY", `Priority must be ${PRIORITIES.join(", ")}.`);
  if (values.plan && !(command === "edit" && values.plan === "none")) assertId(values.plan);
  values["depends-on"]?.forEach(assertId);
  if (values["clear-dependencies"] && values["depends-on"])
    fail("INVALID_ARGUMENTS", "Use either --depends-on or --clear-dependencies.");
  const limit = parseBoundedInteger(values.limit ?? "50", "limit", 1, 100);
  const offset = parseBoundedInteger(values.offset ?? "0", "offset", 0, 10000);
  let result;
  if (command === "create")
    result = createRecord({
      kind: values.kind,
      name: values.name,
      actor: values.actor,
      priority: values.priority,
      plan: values.plan,
      dependsOn: values["depends-on"],
    });
  else if (command === "show") result = getRecord({ id: values.id });
  else if (command === "check" && values.staged) result = checkIndex();
  else if (["list", "next", "check"].includes(command)) {
    const records = queryRecords({
      kind: values.kind,
      status: values.status,
      owner: values.owner,
      plan: values.plan,
      ready: command === "next" || values.ready,
    });
    result =
      command === "check"
        ? { valid: true, records: records.length }
        : command === "next"
          ? records.slice(0, 1)
          : {
              records: records.slice(offset, offset + limit),
              total: records.length,
              offset,
              limit,
              hasMore: offset + limit < records.length,
            };
  } else if (command === "lock") result = inspectLock();
  else {
    if (command === "transition" && values.to === undefined)
      fail("INVALID_ARGUMENTS", "Transition requires --to.");
    result = changeRecord({
      id: values.id,
      actor: values.actor,
      expect: values.expect,
      to: values.to,
      reason: values.reason,
      body: values["body-file"] === undefined ? undefined : readBoundedFile(values["body-file"]),
      priority: values.priority,
      plan: values.plan === "none" ? null : values.plan,
      dependsOn: values["clear-dependencies"] ? [] : values["depends-on"],
    });
  }
  if (values.json) process.stdout.write(`${JSON.stringify({ ok: true, data: result }, null, 2)}\n`);
  else if (command === "create") process.stdout.write(`${result.path}\n`);
  else if (command === "show")
    process.stdout.write(`${describe(result)}\nHash: ${result.hash}\n${result.body}`);
  else if (command === "next")
    process.stdout.write(
      result.length ? `${result.map(describe).join("\n")}\n` : "No matching work records.\n",
    );
  else if (command === "list")
    process.stdout.write(
      `${result.records.map(describe).join("\n")}${result.records.length ? "\n" : ""}Showing ${result.records.length} of ${result.total}; offset ${result.offset}.${result.hasMore ? ` Continue with --offset ${result.offset + result.limit}.` : ""}\n`,
    );
  else if (command === "check")
    process.stdout.write(
      `Valid: ${result.records} work records${result.scope === "index" ? " in the Git index" : ""}.\n`,
    );
  else if (command === "lock") process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else process.stdout.write(`${describe(result)}\nHash: ${result.hash}\n`);
};

const describe = (record) =>
  `${record.id}  ${record.kind}  ${record.status}  ${record.priority}  ${record.title}${record.owner ? `  owner:${record.owner}` : ""}${record.waitingOn.length ? `  [${record.waitingOn.join(", ")}]` : ""}${record.progress ? `  tasks:${record.progress.done}/${record.progress.total} done, ${record.progress.cancelled} cancelled` : ""}`;
const parseBoundedInteger = (value, name, min, max) => {
  if (!/^(0|[1-9]\d*)$/.test(value) || Number(value) < min || Number(value) > max)
    fail("INVALID_ARGUMENTS", `--${name} must be an integer from ${min} to ${max}.`);
  return Number(value);
};
const OPTIONS = {
  kind: { type: "string" },
  name: { type: "string" },
  actor: { type: "string" },
  priority: { type: "string" },
  plan: { type: "string" },
  "depends-on": { type: "string", multiple: true },
  "clear-dependencies": { type: "boolean" },
  id: { type: "string" },
  expect: { type: "string" },
  to: { type: "string" },
  reason: { type: "string" },
  "body-file": { type: "string" },
  status: { type: "string" },
  owner: { type: "string" },
  ready: { type: "boolean" },
  limit: { type: "string" },
  offset: { type: "string" },
  json: { type: "boolean" },
  staged: { type: "boolean" },
  help: { type: "boolean", short: "h" },
};
const COMMAND_OPTIONS = {
  create: ["kind", "name", "actor", "priority", "plan", "depends-on"],
  list: ["kind", "status", "owner", "plan", "ready", "limit", "offset"],
  next: ["kind", "plan"],
  show: ["id"],
  check: ["staged"],
  lock: [],
  edit: [
    "id",
    "actor",
    "expect",
    "reason",
    "body-file",
    "priority",
    "plan",
    "depends-on",
    "clear-dependencies",
  ],
  transition: ["id", "actor", "expect", "to", "reason"],
};
const HELP = `Work records — plans and tasks

pnpm task:create --name "sample" [--actor SESSION] [--plan ID]
pnpm plan:create --name "sample" [--actor SESSION]
pnpm work create --kind task|plan --name NAME [--priority normal] [--depends-on ID ...]
pnpm work list [--kind task|plan] [--status STATUS] [--plan ID] [--owner SESSION] [--ready] [--limit 50] [--offset 0]
pnpm work next [--kind task|plan] [--plan ID]
pnpm work show --id ID [--json]
pnpm work edit --id ID --actor SESSION --expect HASH [--body-file PATH] [--priority PRIORITY]
               [--plan ID|none] [--depends-on ID ... | --clear-dependencies] [--reason TEXT]
pnpm work transition --id ID --to STATUS --actor SESSION --expect HASH [--reason TEXT]
pnpm work check [--staged] [--json]
pnpm work lock [--json]

All commands support --json and --help. Creation uses a UTC date and random ID.
Start with draft, fill the brief, mark ready, then transition to in_progress to claim.
Updates require the hash from show --json; ownership is explicit and never expires.
Blocking, cancelling, releasing, replanning and reopening require a reason.
See docs/work/README.md for completion gates, dependency rules and crash recovery.
`;

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    runWorkCli();
  } catch (error) {
    const detail = { code: error.code ?? "WORK_ERROR", message: error.message };
    if (process.argv.includes("--json"))
      process.stderr.write(`${JSON.stringify({ ok: false, error: detail })}\n`);
    else process.stderr.write(`work: ${detail.code}: ${detail.message}\n`);
    process.exitCode = 1;
  }
}
