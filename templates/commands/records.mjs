#!/usr/bin/env node
// The company's records command. What is kept, the reports and the goal numbers are settings in
// company/records.json; this file is the same in every company, so change the settings, not the code.
// A record is one JSON line in records/<dataset>/<day>.jsonl, written once and never edited. In a
// `state` dataset the newest line of an id is how that thing stands; in a `log` every line counts.
// Run from anywhere: node company/bin/records.mjs help
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const records = join(root, "records");

const TYPES = ["text", "number", "day", "moment", "yes-no", "list"];
const NAME = /^[a-z][a-z0-9-]*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

const [command = "help", ...rest] = process.argv.slice(2);
const { words, flags } = parse(rest);
const check = flags.check === true;

const commands = { help, list, add, set, report, goals, month, invoice, problems };

function parse(args) {
  const out = { words: [], flags: {} };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith("--")) {
      out.words.push(arg);
      continue;
    }
    const next = args[i + 1];
    if (arg === "--check" || next === undefined || next.startsWith("--"))
      out.flags[arg.slice(2)] = true;
    else {
      out.flags[arg.slice(2)] = next;
      i += 1;
    }
  }
  return out;
}

function fail(message) {
  console.error(message);
  process.exit(2);
}

function settings(path = join(root, "company", "records.json")) {
  if (!existsSync(path)) fail(`There is no ${path}; it says what the company keeps.`);
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    return fail(`${path} is not JSON: ${error.message}`);
  }
}

function help() {
  const { datasets = {}, reports = {}, goals: measured = {}, billing } = settings();
  const named = (entries) =>
    Object.entries(entries)
      .map(([name, each]) => `  ${name}${each.about ? `: ${each.about}` : ""}`)
      .join("\n");
  console.log(`node company/bin/records.mjs <command>

  list <dataset> [--where field=value]   How each thing stands, or every line of a log
  add <dataset> '<json>'                 Adds a record to today's file
  set <dataset> <id> '<json>'            Changes fields of one thing and keeps the rest
  report <name>... [--check]             Runs one report or several
  goals [--check]                        Writes each goal's number to reports/goals/
  month [--check]                        Whether a new month began in the last seven days${
    billing ? "\n  invoice <client> <YYYY-MM>             Writes the month's invoice draft" : ""
  }

Datasets
${named(datasets)}

Reports
${named(reports)}

Goal numbers: ${Object.keys(measured).join(", ") || "none"}

With --check, the last line is {"wakeAgent": false} when nothing needs a Bot.`);
}

/** A local calendar day, YYYY-MM-DD, `offset` days from today. */
function day(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The Monday of a day's week, so two days of one week compare equal. */
function weekOf(text) {
  const date = new Date(`${text}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/** Every line of a dataset, oldest day first, each with the day its file names. */
function lines(dataset) {
  const dir = join(records, dataset);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(name))
    .sort()
    .flatMap((name) =>
      readFileSync(join(dir, name), "utf8")
        .split("\n")
        .filter((line) => line.trim() !== "")
        .map((line) => ({ ...JSON.parse(line), day: name.slice(0, 10) })),
    );
}

/** A dataset's rows: how each thing stands now, or every line of a log. */
function rows(config, dataset) {
  const all = lines(dataset);
  if (config.datasets[dataset].shape === "log") return all;
  return [...new Map(all.map((row) => [row.id, row])).values()];
}

const empty = (value) => value === undefined || value === null || value === "";

/**
 * Whether a row meets a condition: a value, one of several, null for empty, or above or below a
 * number or another field of the row.
 */
function meets(row, where = {}) {
  return Object.entries(where).every(([field, wanted]) => {
    const value = row[field];
    if (wanted === null) return empty(value);
    if (Array.isArray(wanted)) return wanted.includes(value);
    if (typeof wanted === "object") {
      const bound = (limit) => (typeof limit === "string" ? row[limit] : limit);
      if (wanted.above !== undefined && !(value > bound(wanted.above))) return false;
      return wanted.below === undefined || value < bound(wanted.below);
    }
    return value === wanted;
  });
}

const total = (list, field) => list.reduce((sum, row) => sum + (Number(row[field]) || 0), 0);
const round = (number) => Math.round(number * 100) / 100;
const keyOf = (row, by) => [by].flat().map((field) => row[field]);

function list() {
  const config = settings();
  const [dataset] = words;
  if (!config.datasets[dataset]) fail(`list takes one of: ${names(config.datasets)}.`);
  const where = typeof flags.where === "string" ? flags.where.split("=") : null;
  for (const row of rows(config, dataset))
    if (!where || String(row[where[0]]) === where.slice(1).join("="))
      console.log(JSON.stringify(row));
}

const names = (entries) => Object.keys(entries ?? {}).join(", ");

function given(text) {
  let record;
  try {
    record = JSON.parse(text ?? "");
  } catch {
    fail("The record is one JSON object in single quotes.");
  }
  if (!record || typeof record !== "object" || Array.isArray(record))
    fail("A record is a JSON object.");
  if ("day" in record) fail("The day is the file's; leave it out of the record.");
  return record;
}

/** What keeps a record from its dataset's fields, in words. */
function misfit(spec, record) {
  for (const [field, type] of Object.entries(spec.fields)) {
    const value = record[field];
    const kind = Array.isArray(type) ? type : type.replace(/!$/, "");
    if (empty(value)) {
      if (!Array.isArray(type) && type.endsWith("!")) return `${field} is missing`;
      continue;
    }
    if (Array.isArray(kind)) {
      if (!kind.includes(value)) return `${field} is one of: ${kind.join(", ")}`;
    } else if (kind === "number") {
      if (typeof value !== "number") return `${field} is a number`;
    } else if (kind === "day") {
      if (!DAY.test(value)) return `${field} is a day, YYYY-MM-DD`;
    } else if (kind === "moment") {
      if (!MOMENT.test(value)) return `${field} is a moment, YYYY-MM-DDTHH:MM`;
    } else if (kind === "yes-no") {
      if (typeof value !== "boolean") return `${field} is true or false`;
    } else if (kind === "list") {
      if (!Array.isArray(value)) return `${field} is a list`;
    } else if (typeof value !== "string") return `${field} is a text`;
  }
  const unknown = Object.keys(record).filter((field) => !(field in spec.fields));
  return unknown.length > 0 ? `it has no field ${unknown.join(", ")}` : null;
}

function append(config, dataset, record) {
  const spec = config.datasets[dataset];
  const problem = misfit(spec, record);
  if (problem) fail(`Not added to ${dataset}: ${problem}. Fields: ${names(spec.fields)}.`);
  const file = join(records, dataset, `${day()}.jsonl`);
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(record)}\n`);
  console.log(`Added to records/${dataset}/${day()}.jsonl`);
}

function add() {
  const config = settings();
  const [dataset, json] = words;
  if (!config.datasets[dataset]) fail(`add takes one of: ${names(config.datasets)}.`);
  append(config, dataset, given(json));
}

function set() {
  const config = settings();
  const [dataset, id, json] = words;
  const spec = config.datasets[dataset];
  if (!spec) fail(`set takes one of: ${names(config.datasets)}.`);
  if (spec.shape === "log") fail(`${dataset} is a log; a line of it is never changed.`);
  const now = rows(config, dataset).find((row) => row.id === id);
  if (!now) fail(`There is no ${id} in ${dataset}; add it first.`);
  const { day: _, ...stands } = now;
  append(config, dataset, { ...stands, ...given(json), id });
}

const REPORTS = {
  /** Things whose day comes within some days and that are still open. */
  due({ of, day: field, within = 0, open, line }, config) {
    const until = day(numberFlag("within", within));
    return rows(config, of)
      .filter((row) => meets(row, open) && !empty(row[field]) && row[field].slice(0, 10) <= until)
      .sort((a, b) => a[field].localeCompare(b[field]))
      .map((row) => {
        const late = row[field].slice(0, 10) < day() ? " (late)" : "";
        return fill(line, row, of) + late;
      });
  },
  /** Things whose number is at or under a limit, the same for all or a field of each. */
  low({ of, number, limit, open, line }, config) {
    return rows(config, of)
      .filter((row) => meets(row, open) && typeof row[number] === "number")
      .filter((row) => row[number] <= (typeof limit === "string" ? (row[limit] ?? 0) : limit))
      .map((row) => fill(line, row, of));
  },
  /** A log's daily rate over its last days against the even daily share of a monthly amount. */
  pace({ of, number, by, days = 3, against, drift = 15 }, config) {
    const log = rows(config, of);
    const last = [...new Set(log.map((row) => row.day))].sort().slice(-days);
    const now = new Date();
    const monthDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const most = numberFlag("drift", drift);
    return rows(config, against.of)
      .filter((plan) => meets(plan, against.open) && plan[against.number] > 0)
      .flatMap((plan) => {
        const mine = log.filter((row) => last.includes(row.day) && row[by] === plan.id);
        const rate = last.length > 0 ? total(mine, number) / last.length : 0;
        const target = plan[against.number] / monthDays;
        const percent = Math.round(((rate - target) / target) * 100);
        return Math.abs(percent) < most
          ? []
          : [
              `${plan.id}: ${round(rate)} a day against ${round(target)}, ${percent > 0 ? "+" : ""}${percent}%`,
            ];
      });
  },
  /** Numbers of a log that went up or down by some amount between its last two days. */
  moved({ of, number, by, up, down, line }, config) {
    const log = rows(config, of);
    const [before, after] = [...new Set(log.map((row) => row.day))].sort().slice(-2);
    if (after === undefined) return [];
    const key = (row) => JSON.stringify(keyOf(row, by));
    const was = new Map(log.filter((row) => row.day === before).map((row) => [key(row), row]));
    return log
      .filter((row) => row.day === after && was.has(key(row)))
      .map((row) => ({ ...row, was: was.get(key(row))[number] }))
      .filter((row) => {
        const change = row[number] - row.was;
        return (up !== undefined && change >= up) || (down !== undefined && change <= -down);
      })
      .map((row) => `${fill(line, row, of)}: ${row.was} -> ${row[number]}`);
  },
  /** Billable time of past months that no invoice covers. */
  unbilled(_, config) {
    const month = day().slice(0, 7);
    return billable(config)
      .filter((group) => !group.invoiced && (!check || group.month < month))
      .map(
        (group) =>
          `${group.client} ${group.month}: ${round(group.hours)} h, ${Math.round(group.amount)} at the rates`,
      );
  },
};

function numberFlag(name, fallback) {
  if (flags[name] === undefined) return fallback;
  const number = Number(flags[name]);
  if (!Number.isFinite(number)) fail(`--${name} takes a number.`);
  return number;
}

/** A row in the report's own line, `{field}` by field; without one, its id and fields. */
function fill(line, row, dataset) {
  if (!line) {
    const { day: _, ...fields } = row;
    return `${dataset} ${JSON.stringify(fields)}`;
  }
  return line.replace(/\{(\w+)\}/g, (_, field) => (empty(row[field]) ? "-" : String(row[field])));
}

function report() {
  const config = settings();
  if (words.length === 0) fail(`report takes one or more of: ${names(config.reports)}.`);
  let news = 0;
  for (const name of words) {
    const spec = config.reports?.[name];
    if (!spec) fail(`report takes one or more of: ${names(config.reports)}.`);
    const found = REPORTS[spec.kind](spec, config);
    news += found.length;
    console.log(`${spec.about ?? name} (${found.length})`);
    for (const line of found) console.log(`- ${line}`);
  }
  if (check && news === 0) console.log(JSON.stringify({ wakeAgent: false }));
}

/** Billable hours per client and month, with whether an invoice covers them. */
function billable(config) {
  const { billing } = config;
  const rates = new Map(rows(config, billing.rates).map((row) => [row.id, row.hourly]));
  const invoiced = new Set(rows(config, billing.invoices).map((row) => row.id));
  const groups = new Map();
  for (const entry of rows(config, billing.time)) {
    if (!entry.billable) continue;
    const month = entry.day.slice(0, 7);
    const id = `${entry.client}-${month}`;
    const group = groups.get(id) ?? { client: entry.client, month, hours: 0, amount: 0, roles: {} };
    group.hours += entry.hours;
    group.amount += entry.hours * (rates.get(entry.role) ?? 0);
    group.roles[entry.role] = (group.roles[entry.role] ?? 0) + entry.hours;
    groups.set(id, group);
  }
  return [...groups].map(([id, group]) => ({ ...group, invoiced: invoiced.has(id) }));
}

function invoice() {
  const config = settings();
  const { billing } = config;
  if (!billing) fail("This company keeps no billable time.");
  const [client, month] = words;
  if (!client || !/^\d{4}-\d{2}$/.test(month ?? "")) fail("invoice takes a client id and YYYY-MM.");
  const record = rows(config, billing.clients).find((row) => row.id === client);
  if (!record) fail(`There is no client ${client} in records/${billing.clients}.`);
  const id = `${client}-${month}`;
  const existing = rows(config, billing.invoices).find((row) => row.id === id);
  if (existing && existing.status !== "draft")
    fail(`The invoice ${id} is ${existing.status}; it is not drafted again.`);
  const rates = new Map(rows(config, billing.rates).map((row) => [row.id, row.hourly]));
  const group = billable(config).find((each) => each.client === client && each.month === month);
  const items = Object.entries(group?.roles ?? {}).map(([role, hours]) => ({
    role,
    hours,
    rate: rates.get(role) ?? 0,
    amount: Math.round(hours * (rates.get(role) ?? 0)),
  }));
  const retainer = record.retainer ?? 0;
  append(config, billing.invoices, {
    id,
    client,
    month,
    status: "draft",
    retainer,
    items,
    total: retainer + total(items, "amount"),
  });
  console.log(`Drafted ${id}: ${retainer + total(items, "amount")}`);
}

const MEASURES = {
  sum: (spec, list) => total(list, spec.number),
  count: (_, list) => list.length,
  ratio: (spec, list) =>
    total(list, spec.over) === 0 ? 0 : total(list, spec.number) / total(list, spec.over),
  /** The share of finished things that were finished by their day, in percent. */
  "on-time": (spec, list) => {
    const done = list.filter((row) => !empty(row[spec.done]));
    if (done.length === 0) return 0;
    return (done.filter((row) => row[spec.done] <= row[spec.day]).length / done.length) * 100;
  },
  /** The share of the things that meet `part`, in percent. */
  share: (spec, list) =>
    list.length === 0
      ? 0
      : (list.filter((row) => meets(row, spec.part)).length / list.length) * 100,
};

function measure(config, spec) {
  const month = day().slice(0, 7);
  const list = rows(config, spec.of).filter(
    (row) =>
      meets(row, spec.where) &&
      (spec.period !== "month" ||
        String(empty(row[spec.by]) ? row.day : row[spec.by]).startsWith(month)),
  );
  return round(MEASURES[spec.kind](spec, list));
}

/**
 * Writes each goal's number to its file. Under --check only a number that changed, or one not read
 * yet this week, is written and wakes the Bot that reports it.
 */
function goals() {
  const config = settings();
  const dir = join(root, "reports", "goals");
  mkdirSync(dir, { recursive: true });
  let news = 0;
  for (const [name, spec] of Object.entries(config.goals ?? {})) {
    const file = join(dir, `${name}.md`);
    const value = measure(config, spec);
    const last = existsSync(file) ? readFileSync(file, "utf8") : "";
    const readOn = /^Read on: (.+)$/m.exec(last)?.[1];
    const same =
      /^Value: (.+)$/m.exec(last)?.[1] === String(value) &&
      readOn !== undefined &&
      weekOf(readOn) === weekOf(day());
    if (check && same) continue;
    news += 1;
    writeFileSync(
      file,
      `# ${name}\n\nValue: ${value}\nRead on: ${day()}\nSource: records/${spec.of}\n`,
    );
    console.log(`reports/goals/${name}.md: ${value}`);
  }
  if (check && news === 0) console.log(JSON.stringify({ wakeAgent: false }));
}

/**
 * Whether a new month began in the last seven days. A routine runs on days of the week, so one that
 * runs once a week with this as its check does its work once a month.
 */
function month() {
  const now = day();
  const begun = Number(now.slice(8)) <= 7;
  console.log(begun ? `The month ${now.slice(0, 7)} began.` : `The month is ${now.slice(0, 7)}.`);
  if (check && !begun) console.log(JSON.stringify({ wakeAgent: false }));
}

/** What is wrong with a settings file, as a JSON list of sentences; `--config` names another file. */
function problems() {
  const config = settings(typeof flags.config === "string" ? resolve(flags.config) : undefined);
  const found = [];
  const datasets = config.datasets ?? {};
  for (const [name, spec] of Object.entries(datasets)) {
    const at = `datasets.${name}`;
    if (!NAME.test(name)) found.push(`${at}: a name is lower case words joined by dashes`);
    if (!["state", "log"].includes(spec.shape)) found.push(`${at}.shape is state or log`);
    if (spec.shape === "state" && spec.fields?.id !== "text!")
      found.push(`${at}.fields.id is "text!", because a state dataset finds each thing by its id`);
    for (const [field, type] of Object.entries(spec.fields ?? {}))
      if (!Array.isArray(type) && !TYPES.includes(String(type).replace(/!$/, "")))
        found.push(`${at}.fields.${field} is a list of values or one of: ${TYPES.join(", ")}`);
  }
  const has = (at, dataset, ...fields) => {
    const spec = datasets[dataset];
    if (!spec) {
      found.push(`${at} reads the dataset ${dataset}, which is not there`);
      return;
    }
    for (const field of fields.flat())
      if (field !== undefined && field !== "day" && !(field in (spec.fields ?? {})))
        found.push(`${at} reads ${dataset}.${field}, which is not a field`);
  };
  const asked = (where) =>
    Object.entries(where ?? {}).flatMap(([field, wanted]) => [
      field,
      ...Object.values(wanted !== null && typeof wanted === "object" ? wanted : {}).filter(
        (bound) => !Array.isArray(wanted) && typeof bound === "string",
      ),
    ]);
  const inLine = (line) => [...(line ?? "").matchAll(/\{(\w+)\}/g)].map((match) => match[1]);
  for (const [name, spec] of Object.entries(config.reports ?? {})) {
    const at = `reports.${name}`;
    if (!Object.hasOwn(REPORTS, spec.kind)) {
      found.push(`${at}.kind is one of: ${names(REPORTS)}`);
      continue;
    }
    if (spec.kind === "unbilled") {
      if (!config.billing) found.push(`${at} needs the billing settings`);
      continue;
    }
    has(at, spec.of, inLine(spec.line), asked(spec.open));
    if (spec.kind === "due") has(at, spec.of, spec.day ?? "its day field");
    else has(at, spec.of, spec.number ?? "its number field");
    if (spec.kind === "low" && typeof spec.limit === "string") has(at, spec.of, spec.limit);
    if (spec.kind === "low" && spec.limit === undefined) found.push(`${at} needs a limit`);
    if (spec.kind === "moved") has(at, spec.of, spec.by ?? "its by fields");
    if (spec.kind === "pace") {
      has(at, spec.of, spec.by ?? "its by field");
      has(at, spec.against?.of, spec.against?.number ?? "its number field");
    }
  }
  for (const [name, spec] of Object.entries(config.goals ?? {})) {
    const at = `goals.${name}`;
    if (!NAME.test(name)) found.push(`${at}: a name is lower case words joined by dashes`);
    if (!Object.hasOwn(MEASURES, spec.kind)) {
      found.push(`${at}.kind is one of: ${names(MEASURES)}`);
      continue;
    }
    has(at, spec.of, asked(spec.where), asked(spec.part), spec.by);
    if (spec.kind === "sum" || spec.kind === "ratio") has(at, spec.of, spec.number ?? "its number");
    if (spec.kind === "ratio") has(at, spec.of, spec.over ?? "its over field");
    if (spec.kind === "on-time") has(at, spec.of, spec.day ?? "its day", spec.done ?? "its done");
  }
  if (config.billing) {
    const { time, clients, invoices, rates } = config.billing;
    has("billing.time", time, ["client", "role", "hours", "billable"]);
    has("billing.clients", clients, ["retainer"]);
    has("billing.invoices", invoices, ["client", "month", "status", "retainer", "items", "total"]);
    has("billing.rates", rates, ["hourly"]);
  }
  console.log(JSON.stringify(found));
}

// Last, once every constant the commands use has its value.
if (Object.hasOwn(commands, command)) commands[command]();
else fail(`Unknown command: ${command}. Run: node company/bin/records.mjs help`);
