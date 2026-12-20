import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { templateCatalog } from "./catalog";
import { joinedRecords, recordsProblems, recordsText } from "./records";

const catalog = templateCatalog();
const source = join(catalog.root, "commands", "records.mjs");
const root = mkdtempSync(join(tmpdir(), "novogent-records-test-"));
const command = join(root, "company", "bin", "records.mjs");
after(() => rmSync(root, { recursive: true, force: true }));

const parts = catalog.roles("en").flatMap((role) => role.records ?? []);
mkdirSync(join(root, "company", "bin"), { recursive: true });
cpSync(source, command);
writeFileSync(join(root, "company", "records.json"), recordsText(joinedRecords(parts)));

const run = (...args: string[]) =>
  execFileSync(process.execPath, [command, ...args], { encoding: "utf8" });
const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
};
const add = (dataset: string, record: object) => run("add", dataset, JSON.stringify(record));
const QUIET = '{"wakeAgent":false}';
const lastLine = (text: string) => text.trim().split("\n").at(-1);

test("a thing stands as its newest line says, and a report lists only what needs a Bot", () => {
  add("leads", { id: "bayview", company: "Bayview", stage: "new", next: "Call", nextOn: day(0) });
  add("leads", { id: "later", company: "Later", stage: "new", next: "Wait", nextOn: day(9) });
  assert.match(run("report", "leads-due", "--check"), /\(1\)\n- bayview Bayview \(new\): Call/);
  run("set", "leads", "bayview", '{"stage":"won"}');
  assert.match(run("list", "leads", "--where", "id=bayview"), /"company":"Bayview","stage":"won"/);
  assert.equal(lastLine(run("report", "leads-due", "--check")), QUIET);
  assert.notEqual(lastLine(run("report", "leads-due")), QUIET);
});

test("a record that misses a field or names an unknown value is refused", () => {
  assert.throws(() => add("leads", { id: "x", stage: "new" }), /company is missing/);
  assert.throws(() => add("leads", { id: "x", company: "X", stage: "maybe" }), /stage is one of/);
  assert.throws(() => add("leads", { id: "x", company: "X", colour: "red" }), /no field colour/);
});

test("stock at its limit and an order past its day wake one run of two reports", () => {
  assert.equal(lastLine(run("report", "stock-low", "orders-late", "--check")), QUIET);
  add("products", { id: "cup", name: "Cup", stock: 4, limit: 5 });
  add("products", { id: "tray", name: "Tray", stock: 9, limit: 5 });
  add("orders", { id: "1042", status: "new", placedOn: day(-3), shipBy: day(-1) });
  const said = run("report", "stock-low", "orders-late", "--check");
  assert.match(said, /\(1\)\n- cup Cup: 4 left/);
  assert.match(said, /- 1042 \(new\): ship by .* \(late\)/);
});

test("a month's invoice adds the fee to the hours at their rates, once", () => {
  add("clients", { id: "bayview", name: "Bayview", status: "active", retainer: 1000 });
  add("rates", { id: "design", hourly: 100 });
  add("time", { who: "one", client: "bayview", role: "design", hours: 2.5, billable: true });
  const month = day(0).slice(0, 7);
  assert.match(run("report", "unbilled"), /bayview .*: 2\.5 h, 250/);
  assert.match(run("invoice", "bayview", month), /Drafted bayview-.*: 1250/);
  assert.match(run("report", "unbilled"), /\(0\)/);
  run("set", "invoices", `bayview-${month}`, '{"status":"sent"}');
  assert.throws(() => run("invoice", "bayview", month), /is sent; it is not drafted again/);
});

test("goal numbers are written when they change and stay quiet when they do not", () => {
  run("goals", "--check");
  const file = join(root, "reports", "goals", "recurring-revenue.md");
  assert.match(readFileSync(file, "utf8"), /^Value: 1000$/m);
  assert.equal(lastLine(run("goals", "--check")), QUIET);
  add("clients", { id: "oak", name: "Oak", status: "active", retainer: 500 });
  assert.match(run("goals", "--check"), /recurring-revenue\.md: 1500/);
  assert.match(readFileSync(file, "utf8"), /^Value: 1500$/m);
});

test("the month's check lets a weekly routine through in the first seven days only", () => {
  const begun = Number(day(0).slice(8)) <= 7;
  assert.equal(lastLine(run("month", "--check")) === QUIET, !begun);
});

test("wrong settings are named one by one", async () => {
  const problems = await recordsProblems(source, {
    datasets: { things: { shape: "state", fields: { id: "text!", size: "weight" } } },
    reports: { big: { kind: "due", of: "thngs", day: "due" } },
    goals: { sum: { kind: "sum", of: "things", number: "price" } },
  });
  assert.deepEqual(
    problems.map((problem) => problem.split(" ")[0]),
    ["datasets.things.fields.size", "reports.big", "reports.big", "goals.sum"],
  );
});
