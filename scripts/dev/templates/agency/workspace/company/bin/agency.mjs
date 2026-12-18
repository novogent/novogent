#!/usr/bin/env node
// Northlight Studio's records command. A record is one JSON line in records/<dataset>/<day>.jsonl,
// written once and never edited; the newest line for an id is its current state. The reports
// take --check for routines: when nothing needs a Bot, the last line is {"wakeAgent": false}.
// Run from anywhere: node company/bin/agency.mjs help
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

/** The fields each daily dataset needs, and the values a field may take where they are fixed. */
const DATASETS = {
  leads: { needs: ["id", "company", "source", "service", "stage", "owner"] },
  time: { needs: ["who", "client", "role", "hours", "billable"] },
  ads: { needs: ["client", "campaign", "channel", "spend", "conversions", "revenue"] },
  seo: { needs: ["client", "keyword", "position", "url"] },
  content: { needs: ["id", "client", "title", "channel", "stage", "due", "owner"] },
  social: { needs: ["id", "client", "network", "at", "approved", "owner"] },
};
const STAGES = {
  leads: ["new", "discovery", "proposal", "won", "lost"],
  content: ["brief", "draft", "review", "approved", "published"],
};
const NUMBERS = ["hours", "spend", "conversions", "revenue", "position", "budgetUsd"];
const DELIVERY_STAGES = ["discovery", "design", "build", "qa", "release", "care"];

const [command, sub, ...rest] = process.argv.slice(2);
const flags = parseFlags(sub?.startsWith("--") ? [sub, ...rest] : rest);
const check = flags.check === true;

const commands = {
  help,
  clients,
  add: () => add(sub, rest[0]),
  leads: () => (sub === "due" ? leadsDue() : usage("leads due")),
  time: () => (sub === "unbilled" ? timeUnbilled() : usage("time unbilled")),
  invoice: () => (sub === "draft" ? invoiceDraft() : usage("invoice draft")),
  ads: () => (sub === "pacing" ? adsPacing() : usage("ads pacing")),
  seo: () => (sub === "movers" ? seoMovers() : usage("seo movers")),
  content: () => (sub === "due" ? contentDue() : usage("content due")),
  social: () => (sub === "queue" ? socialQueue() : usage("social queue")),
  delivery: () =>
    sub === "status" ? deliveryStatus() : sub === "done" ? deliveryDone() : usage("delivery"),
  goals,
};
const run = commands[command ?? "help"];
if (!run) usage(command);
else run();

function help() {
  console.log(`node company/bin/agency.mjs <command>

  clients                                   Every client with its services and retainer
  add <dataset> '<json>'                    Appends one record to today's file of the dataset
                                            (${Object.keys(DATASETS).join(", ")})
  leads due [--days N]                      Open leads whose next step is due within N days
  time unbilled                             Billable hours no invoice covers, by client and month
  invoice draft --client ID --month YYYY-MM Writes the month's invoice draft from its time
  ads pacing [--drift PCT]                  Campaigns whose daily run rate is off their budget
  seo movers [--drop N]                     Keywords that fell N or more places since last week
  content due [--days N]                    Pieces due within N days that are not approved yet
  social queue [--days N]                   Posts going out within N days without approval
  delivery status [--stage STAGE]           Each project's next milestone and its risk
  delivery done --project ID --milestone NAME  Marks a milestone done today
  goals                                     Writes every goal's number to reports/goals/

Reports take --check: when nothing needs a Bot, the last line is {"wakeAgent": false}.`);
}

function usage(what) {
  console.error(`Unknown command: ${what ?? ""}. Run: node company/bin/agency.mjs help`);
  process.exit(2);
}

function parseFlags(args) {
  const out = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith("--")) continue;
    const next = args[i + 1];
    if (next === undefined || next.startsWith("--")) out[arg.slice(2)] = true;
    else {
      out[arg.slice(2)] = next;
      i += 1;
    }
  }
  return out;
}

function numberFlag(name, fallback) {
  const value = flags[name];
  if (value === undefined) return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) fail(`--${name} takes a number.`);
  return number;
}

function fail(message) {
  console.error(message);
  process.exit(2);
}

/** A local calendar day, YYYY-MM-DD, `offset` days from today. */
function day(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function daysBetween(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** Every record of a daily dataset, oldest day first, each with the day its file names. */
function read(dataset) {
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

/** The newest line of each id: a record's current state. */
function latest(rows) {
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}

function readJson(path, fallback) {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback;
}

function readClients() {
  const dir = join(records, "clients");
  return existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.endsWith(".json"))
        .sort()
        .map((name) => readJson(join(dir, name)))
    : [];
}

/** Prints a report's findings; under --check an empty report lets the routine end unwoken. */
function report(title, lines) {
  console.log(`${title} (${lines.length})`);
  for (const line of lines) console.log(`- ${line}`);
  if (check && lines.length === 0) console.log(JSON.stringify({ wakeAgent: false }));
}

function clients() {
  for (const client of readClients()) {
    const money = client.retainerUsd ? `, retainer ${client.retainerUsd} USD/month` : "";
    console.log(
      `${client.id}: ${client.name} (${client.status}), ${client.services.join(", ")}${money}, lead ${client.lead}`,
    );
  }
}

function add(dataset, json) {
  const spec = DATASETS[dataset];
  if (!spec) fail(`add takes one of: ${Object.keys(DATASETS).join(", ")}.`);
  let record;
  try {
    record = JSON.parse(json ?? "");
  } catch {
    fail("add takes the record as one JSON object in single quotes.");
  }
  if (!record || typeof record !== "object" || Array.isArray(record))
    fail("A record is a JSON object.");
  const missing = spec.needs.filter((field) => record[field] === undefined);
  if (missing.length > 0) fail(`A ${dataset} record needs: ${missing.join(", ")}.`);
  for (const field of NUMBERS)
    if (record[field] !== undefined && typeof record[field] !== "number")
      fail(`${field} is a number.`);
  const stages = STAGES[dataset];
  if (stages && !stages.includes(record.stage)) fail(`stage is one of: ${stages.join(", ")}.`);
  if ("day" in record) fail("The day is the file's; leave it out of the record.");
  const file = join(records, dataset, `${day()}.jsonl`);
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(record)}\n`);
  console.log(`Added to records/${dataset}/${day()}.jsonl`);
}

function leadsDue() {
  const until = day(numberFlag("days", 0));
  const due = latest(read("leads"))
    .filter((lead) => !["won", "lost"].includes(lead.stage) && lead.nextOn && lead.nextOn <= until)
    .sort((a, b) => a.nextOn.localeCompare(b.nextOn));
  report(
    "Leads with a next step due",
    due.map(
      (lead) =>
        `${lead.id} ${lead.company} (${lead.stage}, ${lead.service}): ${lead.next} by ${lead.nextOn}, ${lead.owner}`,
    ),
  );
}

/** Billable hours and their value per client and month, with whether an invoice covers them. */
function billable() {
  const rates = readJson(join(records, "rates.json"), { hourly: {} }).hourly;
  const groups = new Map();
  for (const entry of read("time")) {
    if (!entry.billable) continue;
    const month = entry.day.slice(0, 7);
    const key = `${entry.client} ${month}`;
    const group = groups.get(key) ?? {
      client: entry.client,
      month,
      hours: 0,
      amount: 0,
      roles: {},
    };
    group.hours += entry.hours;
    group.amount += entry.hours * (rates[entry.role] ?? 0);
    group.roles[entry.role] = (group.roles[entry.role] ?? 0) + entry.hours;
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    invoiced: existsSync(join(records, "invoices", group.month, `${group.client}.json`)),
  }));
}

function timeUnbilled() {
  const month = day().slice(0, 7);
  // A month still running is billed at its end; only a past month's open time needs a Bot.
  const open = billable().filter((g) => !g.invoiced && (!check || g.month < month));
  report(
    "Billable time without an invoice",
    open.map(
      (g) => `${g.client} ${g.month}: ${g.hours} h, ${Math.round(g.amount)} USD at the rate card`,
    ),
  );
}

function invoiceDraft() {
  const client = flags.client;
  const month = flags.month;
  if (typeof client !== "string" || typeof month !== "string" || !/^\d{4}-\d{2}$/.test(month))
    fail("invoice draft takes --client ID --month YYYY-MM.");
  const record = readClients().find((c) => c.id === client);
  if (!record) fail(`No client ${client} in records/clients.`);
  const file = join(records, "invoices", month, `${client}.json`);
  const existing = readJson(file, null);
  if (existing && existing.status !== "draft")
    fail(`The ${month} invoice of ${client} is ${existing.status}; it is not drafted again.`);
  const rates = readJson(join(records, "rates.json"), { hourly: {} }).hourly;
  const group = billable().find((g) => g.client === client && g.month === month);
  const lines = Object.entries(group?.roles ?? {}).map(([role, hours]) => ({
    role,
    hours,
    rate: rates[role] ?? 0,
    amount: Math.round(hours * (rates[role] ?? 0)),
  }));
  const retainerUsd = record.retainerUsd ?? 0;
  const invoice = {
    client,
    month,
    status: "draft",
    retainerUsd,
    lines,
    totalUsd: retainerUsd + lines.reduce((sum, line) => sum + line.amount, 0),
    draftedOn: day(),
  };
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(invoice, null, 2)}\n`);
  console.log(`Drafted records/invoices/${month}/${client}.json: ${invoice.totalUsd} USD`);
}

function adsPacing() {
  const drift = numberFlag("drift", 15);
  const campaigns = readJson(join(records, "ads", "campaigns.json"), []);
  const rows = read("ads");
  const days = [...new Set(rows.map((row) => row.day))].sort().slice(-3);
  const now = new Date();
  const monthDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const off = [];
  for (const campaign of campaigns) {
    const spend = rows
      .filter((r) => days.includes(r.day) && r.campaign === campaign.campaign)
      .reduce((sum, r) => sum + r.spend, 0);
    // The run rate of the last three days of data against the budget's even daily share.
    const rate = days.length > 0 ? spend / days.length : 0;
    const target = campaign.monthlyBudget / monthDays;
    const pct = Math.round(((rate - target) / target) * 100);
    if (Math.abs(pct) >= drift)
      off.push(
        `${campaign.client} / ${campaign.campaign} (${campaign.channel}): ${Math.round(rate)} USD/day against ${Math.round(target)}, ${pct > 0 ? "+" : ""}${pct}%`,
      );
  }
  report(`Campaigns off pace by ${drift}% or more`, off);
}

function seoMovers() {
  const drop = numberFlag("drop", 3);
  const rows = read("seo");
  const days = [...new Set(rows.map((row) => row.day))].sort();
  const [before, after] = days.slice(-2);
  const key = (row) => `${row.client} ${row.keyword}`;
  const old = new Map(rows.filter((r) => r.day === before).map((r) => [key(r), r]));
  const fallen = rows
    .filter((r) => r.day === after && old.has(key(r)))
    .map((r) => ({ ...r, was: old.get(key(r)).position }))
    .filter((r) => r.position - r.was >= drop)
    .map((r) => `${r.client} "${r.keyword}": ${r.was} -> ${r.position} (${r.url})`);
  report(`Keywords down ${drop} or more places since ${before ?? "the last snapshot"}`, fallen);
}

function contentDue() {
  const until = day(numberFlag("days", 3));
  const due = latest(read("content"))
    .filter((item) => !["approved", "published"].includes(item.stage) && item.due <= until)
    .sort((a, b) => a.due.localeCompare(b.due));
  report(
    "Content due and not approved",
    due.map(
      (item) =>
        `${item.id} ${item.client} "${item.title}" (${item.channel}): ${item.stage}, due ${item.due}, ${item.owner}`,
    ),
  );
}

function socialQueue() {
  const until = day(numberFlag("days", 2));
  const today = day();
  const waiting = latest(read("social"))
    .filter(
      (post) => !post.approved && post.at.slice(0, 10) >= today && post.at <= `${until}T23:59`,
    )
    .sort((a, b) => a.at.localeCompare(b.at));
  report(
    "Posts going out without approval",
    waiting.map(
      (post) => `${post.id} ${post.client} on ${post.network} at ${post.at}, ${post.owner}`,
    ),
  );
}

function readProjects() {
  const dir = join(records, "delivery", "projects");
  return existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.endsWith(".json"))
        .sort()
        .map((name) => ({ file: join(dir, name), ...readJson(join(dir, name)) }))
    : [];
}

function deliveryStatus() {
  const stage = flags.stage;
  if (stage !== undefined && !DELIVERY_STAGES.includes(stage))
    fail(`--stage is one of: ${DELIVERY_STAGES.join(", ")}.`);
  const today = day();
  const lines = [];
  for (const project of readProjects()) {
    if (stage && project.stage !== stage) continue;
    const next = project.milestones.find((m) => !m.done);
    const left = next ? daysBetween(today, next.due) : null;
    // A milestone three days out or late is a risk the client hears about from us first.
    const risk = left !== null && left <= 3;
    if (check && !risk) continue;
    const when =
      left === null
        ? "no open milestone"
        : left < 0
          ? `"${next.name}" ${-left} days late`
          : `"${next.name}" in ${left} days`;
    lines.push(
      `${project.id} (${project.client}, ${project.stage}): ${when}${risk ? ", AT RISK" : ""}, lead ${project.lead}`,
    );
  }
  report(check ? "Projects at risk" : "Projects", lines);
}

function deliveryDone() {
  const project = readProjects().find((p) => p.id === flags.project);
  if (!project) fail("delivery done takes --project ID of records/delivery/projects.");
  const milestone = project.milestones.find((m) => m.name === flags.milestone);
  if (!milestone) fail(`No milestone "${flags.milestone}" in ${project.id}.`);
  milestone.done = day();
  const { file, ...stored } = project;
  writeFileSync(file, `${JSON.stringify(stored, null, 2)}\n`);
  console.log(`${project.id}: "${milestone.name}" done on ${milestone.done}`);
}

function goals() {
  const month = day().slice(0, 7);
  const signed = readClients().filter((c) => ["active", "onboarding"].includes(c.status));
  const milestones = readProjects().flatMap((p) => p.milestones.filter((m) => m.done));
  const onTime = milestones.filter((m) => m.done <= m.due).length;
  const leads = latest(read("leads")).filter(
    (lead) => lead.day.startsWith(month) && ["discovery", "proposal", "won"].includes(lead.stage),
  );
  const ads = read("ads").filter((row) => row.day.startsWith(month));
  const spend = ads.reduce((sum, row) => sum + row.spend, 0);
  const revenue = ads.reduce((sum, row) => sum + row.revenue, 0);
  const values = [
    [
      "mrr",
      "Monthly recurring revenue",
      signed.reduce((s, c) => s + (c.retainerUsd ?? 0), 0),
      "USD",
      "records/clients",
    ],
    [
      "retainers",
      "Retainer clients",
      signed.filter((c) => c.retainerUsd > 0).length,
      "clients",
      "records/clients",
    ],
    [
      "on-time",
      "Milestones delivered on time",
      milestones.length ? Math.round((onTime / milestones.length) * 100) : 0,
      "%",
      "records/delivery/projects",
    ],
    ["leads", "Qualified leads this month", leads.length, "leads", "records/leads"],
    [
      "roas",
      "Blended client ROAS this month",
      spend ? Math.round((revenue / spend) * 100) / 100 : 0,
      "x",
      "records/ads",
    ],
  ];
  const dir = join(root, "reports", "goals");
  mkdirSync(dir, { recursive: true });
  for (const [file, title, value, unit, source] of values) {
    writeFileSync(
      join(dir, `${file}.md`),
      `# ${title}\n\nValue: ${value}\nUnit: ${unit}\nRead on: ${day()}\nSource: ${source}\n`,
    );
    console.log(`reports/goals/${file}.md: ${value} ${unit}`);
  }
}
