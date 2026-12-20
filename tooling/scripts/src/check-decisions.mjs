import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

export const decisionStatuses = ["Proposed", "Accepted"];
const sections = [
  "Context",
  "Decision",
  "Alternatives and consequences",
  "Implementation and evidence",
  "Verification",
  "Revisit conditions",
];
const catalogStart = "<!-- decision-catalog:start -->";
const catalogEnd = "<!-- decision-catalog:end -->";

function visibleText(source) {
  return source
    .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm, "")
    .replace(/<!--[\s\S]*?-->/g, "");
}

/** Parses one record and throws on a malformed filename, header or section order. */
export function inspectRecord(name, source) {
  const filename = /^(\d{3})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.exec(name);
  if (!filename || filename[1] === "000") throw new Error("invalid record filename");
  const id = `ADR-${filename[1]}`;
  const visible = visibleText(source);
  const headings = [...visible.matchAll(/^# (.+)$/gm)];
  if (headings.length !== 1 || !headings[0][1].startsWith(`${id}: `))
    throw new Error(`H1 must identify ${id}`);
  const title = headings[0][1].slice(id.length + 2);
  if (!title.trim() || title.includes("|")) throw new Error("invalid title");
  const fields = {};
  for (const key of ["Status", "Date", "Basis", "Evidence"]) {
    const values = [...visible.matchAll(new RegExp(`^> ${key}: (.+)$`, "gm"))];
    if (values.length !== 1 || !values[0][1].trim())
      throw new Error(`exactly one ${key} is required`);
    fields[key] = values[0][1].trim();
  }
  if (!decisionStatuses.includes(fields.Status))
    throw new Error(`status must be ${decisionStatuses.join(" or ")}, not ${fields.Status}`);
  const date = new Date(`${fields.Date}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(fields.Date) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== fields.Date
  )
    throw new Error("invalid date");
  const actual = [...visible.matchAll(/^## (.+)$/gm)];
  if (new Set(actual.map((match) => match[1])).size !== actual.length)
    throw new Error("duplicate section");
  let previous = -1;
  for (const section of sections) {
    const index = actual.findIndex((match) => match[1] === section);
    if (index <= previous) throw new Error(`missing or out-of-order ${section}`);
    const start = actual[index].index + actual[index][0].length;
    const end = actual[index + 1]?.index ?? visible.length;
    if (!visible.slice(start, end).trim()) throw new Error(`empty ${section}`);
    previous = index;
  }
  if (/^(?:<<<<<<<|=======|>>>>>>>)/m.test(visible)) throw new Error("unresolved merge marker");
  return { id, title, status: fields.Status, name, visible };
}

/**
 * Reads every record under the Novogent skill's `decisions/` and checks it against the catalog in
 * `.agents/README.md`. `area` is the reference the catalog names as the record's owner.
 */
export function checkDecisions(root) {
  const errors = [];
  const records = new Map();
  const fail = (path, message) => errors.push(`${relative(root, path)}: ${message}`);
  const skillsDirectory = join(root, ".agents/skills");
  for (const skill of readdirSync(skillsDirectory).sort()) {
    const directory = join(skillsDirectory, skill, "decisions");
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      continue;
    }
    if (skill !== "novogent") {
      fail(directory, "Only the novogent skill holds decisions");
      continue;
    }
    for (const entry of entries) {
      const path = join(directory, entry.name);
      try {
        if (!entry.isFile() || lstatSync(path).size > 256 * 1024)
          throw new Error("record must be a regular file under 256 KiB");
        const record = inspectRecord(entry.name, readFileSync(path, "utf8"));
        if (records.has(record.id))
          throw new Error(
            `duplicate ${record.id}; also ${relative(root, records.get(record.id).path)}`,
          );
        records.set(record.id, { ...record, path });
      } catch (error) {
        fail(path, error.message);
      }
    }
  }
  if (records.size === 0) fail(skillsDirectory, "No decision records found");

  const indexPath = join(root, ".agents/README.md");
  const index = readFileSync(indexPath, "utf8");
  const block = index.split(catalogStart)[1]?.split(catalogEnd)[0];
  if (block === undefined) fail(indexPath, "Missing decision catalog markers");
  const rows = [
    ...(block ?? "").matchAll(
      /^\|\s*\[(ADR-\d{3})\]\(([^)]+)\)\s*\|\s*([^|]+?)\s*\|\s*(\w+)\s*\|\s*\[([^\]]+)\]\(([^)]+)\)\s*\|$/gm,
    ),
  ];
  const listed = [];
  for (const [, id, target, title, status, area, areaTarget] of rows) {
    const record = records.get(id);
    if (
      !record ||
      listed.includes(id) ||
      target !== `skills/novogent/decisions/${record.name}` ||
      title !== record.title ||
      status !== record.status ||
      areaTarget !== `skills/novogent/references/${area}.md`
    )
      fail(indexPath, `Catalog row disagrees with record: ${id}`);
    else record.area = area;
    listed.push(id);
  }
  if (listed.join() !== [...listed].sort().join())
    fail(indexPath, "Catalog rows must be ordered by ID");
  for (const id of records.keys())
    if (!listed.includes(id)) fail(indexPath, `Missing catalog row: ${id}`);

  for (const record of records.values())
    for (const [, id] of record.visible.matchAll(/\b(ADR-\d{3})\b/g))
      if (!records.has(id)) fail(record.path, `Unknown decision ${id}`);
  return { errors, records };
}
