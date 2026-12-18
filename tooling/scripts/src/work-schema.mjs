import { basename } from "node:path";
import { parseDocument, stringify } from "yaml";

export const fail = (code, message) => {
  throw Object.assign(new Error(message), { code });
};

export const assertText = (value, label, limit = 2000) => {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value !== value.trim() ||
    value.length > limit ||
    /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)
  )
    fail(
      "INVALID_TEXT",
      `${label} must be non-empty, single-line text (at most ${limit} characters).`,
    );
  return value;
};

export const assertId = (value) => {
  if (typeof value !== "string" || !/^[a-z0-9]{8}$/.test(value))
    fail("INVALID_ID", "Use an exact eight-character lowercase alphanumeric ID.");
  return value;
};

export const normalizeName = (name) => {
  if (typeof name !== "string" || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name))
    fail("INVALID_NAME", "Provide --name with a non-empty, single-line title.");
  const title = assertText(name.trim(), "Name", 1000);
  const slug = title
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .normalize("NFC");
  if (!slug) fail("INVALID_NAME", "Name must contain at least one letter or number.");
  if (Buffer.byteLength(`2000-01-01-${slug}-00000000.md`) > 255)
    fail("INVALID_NAME", "Name is too long for a filename. Use a shorter name.");
  return { title, slug };
};

export const parseRecord = (path, kind, source) => {
  const match = /^(\d{4}-\d{2}-\d{2})-([\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*)-([a-z0-9]{8})\.md$/u.exec(
    basename(path),
  );
  if (!match || match[2] !== match[2].toLowerCase() || !validDate(`${match[1]}T00:00:00.000Z`))
    fail(
      "INVALID_FILENAME",
      `${path}: expected YYYY-MM-DD-kebab-case-name-xxxxxxxx.md with a real date.`,
    );
  if (Buffer.byteLength(source) > MAX_RECORD_BYTES)
    fail("RECORD_TOO_LARGE", `${path}: record exceeds ${MAX_RECORD_BYTES} bytes.`);
  if (source.includes("\u0000") || source.includes("<<<<<<<") || source.includes(">>>>>>>"))
    fail("INVALID_DOCUMENT", `${path}: contains a NUL or unresolved merge-conflict marker.`);
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(source);
  if (!frontmatter)
    fail("INVALID_METADATA", `${path}: missing YAML frontmatter; migrate the record explicitly.`);
  if (Buffer.byteLength(frontmatter[1]) > MAX_METADATA_BYTES)
    fail("METADATA_TOO_LARGE", `${path}: metadata exceeds ${MAX_METADATA_BYTES} bytes.`);
  const document = parseDocument(frontmatter[1], {
    version: "1.2",
    schema: "core",
    uniqueKeys: true,
    strict: true,
  });
  const diagnostics = [...document.errors, ...document.warnings];
  if (diagnostics.length)
    fail("INVALID_METADATA", `${path}: ${diagnostics.map((error) => error.message).join("; ")}`);
  let metadata;
  try {
    metadata = document.toJS({ maxAliasCount: 0 });
  } catch (error) {
    fail("INVALID_METADATA", `${path}: ${error.message}`);
  }
  validateMetadata(metadata, kind, match[1]);
  const body = source.slice(frontmatter[0].length);
  const { title, sections, rawSections } = parseBody(body, kind);
  const record = {
    id: match[3],
    date: match[1],
    kind,
    path,
    source,
    body,
    title,
    metadata,
    document,
    sections,
    rawSections,
  };
  if (["ready", "in_progress", "blocked", "done"].includes(metadata.status)) validateBrief(record);
  if (metadata.status === "done") {
    if (criteria(record).some((item) => !item.checked))
      fail(
        "INCOMPLETE_ACCEPTANCE",
        `${path}: completion requires every acceptance checkbox checked.`,
      );
    if (!substantive(sections.get("Evidence")))
      fail("MISSING_EVIDENCE", `${path}: completion requires recorded Evidence.`);
  }
  return record;
};

// The body starts after one blank line and ends with one newline, as the formatter leaves Markdown.
const bodyText = (body) => `${body.replace(/^(\r?\n)+/, "").trimEnd()}\n`;

export const serializeRecord = (metadata, body, document) => {
  if (document) {
    const next = document.clone();
    const previous = document.toJS({ maxAliasCount: 0 });
    for (const [key, value] of Object.entries(metadata)) {
      if (JSON.stringify(previous[key]) !== JSON.stringify(value)) next.set(key, value);
    }
    return `---\n${next.toString({ lineWidth: 0 })}---\n\n${bodyText(body)}`;
  }
  return `---\n${stringify(metadata, { lineWidth: 0 })}---\n\n${bodyText(body)}`;
};

export const createBody = (title, kind) =>
  `\n# ${title}\n\n${requiredSections(kind)
    .map(
      (section) =>
        `## ${section}\n\n${section === "Acceptance criteria" ? "- [ ] " : ""}<!-- ${SECTION_PROMPTS[section]} -->\n`,
    )
    .join("\n")}`;

export const validateBrief = (record) => {
  for (const name of [
    "Objective",
    "Scope",
    "Verification",
    ...(record.kind === "plan" ? ["Delivery strategy"] : []),
  ]) {
    if (!substantive(record.sections.get(name)))
      fail("INCOMPLETE_BRIEF", `${record.path}: fill ${name} before marking ready.`);
  }
  const items = criteria(record);
  if (!items.length || items.some((item) => !substantive(item.text)))
    fail("INCOMPLETE_BRIEF", `${record.path}: provide concrete acceptance checkboxes.`);
};

export const criteria = (record) =>
  [...record.sections.get("Acceptance criteria").matchAll(/^- \[([ xX])\][ \t]*(.*)$/gm)].map(
    (match) => ({
      checked: match[1].toLowerCase() === "x",
      text: match[2],
    }),
  );

export const validateGraph = (records) => {
  const byId = new Map(records.map((record) => [record.id, record]));
  if (byId.size !== records.length)
    fail(
      "DUPLICATE_ID",
      "IDs must be unique across all tasks and plans, including terminal records.",
    );
  const children = childIndex(records);
  const edges = new Map();
  for (const record of records) {
    const { metadata: meta } = record;
    for (const id of meta.dependsOn) {
      const target = byId.get(id);
      if (!target) fail("MISSING_REFERENCE", `${record.id}: dependency ${id} does not exist.`);
      if (target.kind !== record.kind)
        fail(
          "WRONG_REFERENCE_KIND",
          `${record.id}: dependencies must reference another ${record.kind}.`,
        );
      if (["in_progress", "done"].includes(meta.status) && target.metadata.status !== "done")
        fail(
          "UNSATISFIED_DEPENDENCY",
          `${record.id}: dependency ${id} is ${target.metadata.status}, not done.`,
        );
    }
    const prerequisites = [...meta.dependsOn];
    if (record.kind === "task" && meta.plan) {
      const plan = byId.get(meta.plan);
      if (!plan || plan.kind !== "plan")
        fail("INVALID_PLAN", `${record.id}: plan ${meta.plan} must reference an existing plan.`);
      prerequisites.push(...plan.metadata.dependsOn);
      if (meta.status === "in_progress" && plan.metadata.status !== "in_progress")
        fail("INACTIVE_PLAN", `${record.id}: start plan ${plan.id} before starting its tasks.`);
    }
    if (record.kind === "plan") {
      const members = children.get(record.id) ?? [];
      prerequisites.push(...members.map((member) => member.id));
      if (["ready", "in_progress", "blocked", "done"].includes(meta.status) && members.length === 0)
        fail("EMPTY_PLAN", `${record.id}: a ready plan needs at least one task.`);
      if (
        TERMINAL.includes(meta.status) &&
        members.some((member) => !TERMINAL.includes(member.metadata.status))
      )
        fail(
          "OPEN_PLAN_TASKS",
          `${record.id}: finish or cancel open tasks before closing the plan.`,
        );
      if (meta.status === "done" && !members.some((member) => member.metadata.status === "done"))
        fail("EMPTY_DELIVERY", `${record.id}: a completed plan needs at least one completed task.`);
    }
    edges.set(record.id, new Set(prerequisites));
  }
  // Completion edges include plan members and their inherited plan prerequisites.
  const remaining = new Map([...edges].map(([id, dependencies]) => [id, dependencies.size]));
  const dependents = new Map();
  for (const [id, dependencies] of edges)
    for (const dependency of dependencies) {
      if (!dependents.has(dependency)) dependents.set(dependency, []);
      dependents.get(dependency).push(id);
    }
  const ready = [...remaining].filter(([, count]) => count === 0).map(([id]) => id);
  for (let index = 0; index < ready.length; index += 1)
    for (const id of dependents.get(ready[index]) ?? []) {
      remaining.set(id, remaining.get(id) - 1);
      if (remaining.get(id) === 0) ready.push(id);
    }
  if (ready.length !== records.length)
    fail(
      "DEPENDENCY_CYCLE",
      `Dependency cycle affects: ${[...remaining]
        .filter(([, count]) => count > 0)
        .map(([id]) => id)
        .join(", ")}.`,
    );
};

export const childIndex = (records) => {
  const children = new Map();
  for (const record of records)
    if (record.kind === "task" && record.metadata.plan) {
      if (!children.has(record.metadata.plan)) children.set(record.metadata.plan, []);
      children.get(record.metadata.plan).push(record);
    }
  return children;
};

export const readyReasons = (record, byId) => {
  const reasons = [];
  if (record.metadata.status !== "ready") reasons.push(`status:${record.metadata.status}`);
  for (const id of record.metadata.dependsOn)
    if (byId.get(id).metadata.status !== "done") reasons.push(`dependency:${id}`);
  if (
    record.kind === "task" &&
    record.metadata.plan &&
    byId.get(record.metadata.plan).metadata.status !== "in_progress"
  )
    reasons.push(`plan:${record.metadata.plan}`);
  return reasons;
};

const validateMetadata = (meta, kind, date) => {
  exactKeys(
    meta,
    [
      "schemaVersion",
      "status",
      "priority",
      "owner",
      "dependsOn",
      "reason",
      "history",
      ...(kind === "task" ? ["plan"] : []),
    ],
    "Metadata",
  );
  if (meta.schemaVersion !== 1)
    fail("UNSUPPORTED_SCHEMA", "Only schemaVersion: 1 is supported; migrate explicitly.");
  if (!STATUSES.includes(meta.status))
    fail("INVALID_STATUS", `Unknown status: ${String(meta.status)}.`);
  if (!PRIORITIES.includes(meta.priority))
    fail("INVALID_PRIORITY", `Priority must be ${PRIORITIES.join(", ")}.`);
  if (meta.owner !== null) assertText(meta.owner, "Owner", 120);
  if ((meta.status === "in_progress") !== (meta.owner !== null))
    fail("INVALID_OWNER", "Only in_progress records have an owner, and that owner is required.");
  if (kind === "task" && meta.plan !== null) assertId(meta.plan);
  if (
    !Array.isArray(meta.dependsOn) ||
    meta.dependsOn.length > 100 ||
    new Set(meta.dependsOn).size !== meta.dependsOn.length
  )
    fail("INVALID_DEPENDENCIES", "dependsOn must be an array of at most 100 distinct IDs.");
  meta.dependsOn.forEach(assertId);
  if (["blocked", "cancelled"].includes(meta.status)) assertText(meta.reason, "Reason");
  else if (meta.reason !== null)
    fail("INVALID_REASON", "Only blocked or cancelled records have a current reason.");
  if (!Array.isArray(meta.history) || !meta.history.length || meta.history.length > 500)
    fail("INVALID_HISTORY", "history must contain 1–500 events.");
  let previous = null;
  for (const event of meta.history) {
    exactKeys(event, ["at", "actor", "action", "from", "to", "reason"], "History event");
    if (!validDate(event.at) || (previous && event.at < previous.at))
      fail(
        "INVALID_HISTORY",
        "History timestamps must be UTC ISO timestamps in chronological order.",
      );
    assertText(event.actor, "Actor", 120);
    if (event.reason !== null) assertText(event.reason, "History reason");
    if (!previous) {
      if (
        event.action !== "create" ||
        event.from !== null ||
        event.to !== "draft" ||
        event.at.slice(0, 10) !== date
      )
        fail(
          "INVALID_HISTORY",
          "History must start with creation in draft on the filename's UTC date.",
        );
    } else if (
      event.from !== previous.to ||
      (event.action === "edit"
        ? event.to !== event.from || TERMINAL.includes(event.from)
        : event.action !== "transition" || !TRANSITIONS[event.from]?.includes(event.to))
    ) {
      fail("INVALID_HISTORY", "History contains a broken or unsupported transition.");
    }
    if (event.action === "transition" && needsReason(event.from, event.to) && !event.reason)
      fail("INVALID_HISTORY", "Blocking, cancellation, release and reopening need a reason.");
    previous = event;
  }
  if (previous.to !== meta.status || (meta.owner !== null && previous.actor !== meta.owner))
    fail("INVALID_HISTORY", "Current status and owner must agree with the latest history event.");
  if (["blocked", "cancelled"].includes(meta.status) && previous.reason !== meta.reason)
    fail("INVALID_HISTORY", "Current reason must agree with the latest history event.");
};

export const needsReason = (from, to) =>
  ["draft", "blocked", "cancelled"].includes(to) ||
  TERMINAL.includes(from) ||
  (from === "in_progress" && to === "ready");

const exactKeys = (value, keys, label) => {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== keys.length ||
    keys.some((key) => !Object.hasOwn(value, key))
  )
    fail("INVALID_METADATA", `${label} must contain exactly: ${keys.join(", ")}.`);
};

const validDate = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;

const parseBody = (body, kind) => {
  const sections = new Map();
  const rawSections = new Map();
  let title;
  let section;
  let fence;
  const rawLines = body.split(/\r?\n/);
  const visible = body.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\r\n]/g, " "));
  if (visible.includes("<!--")) fail("INVALID_DOCUMENT", "Close HTML comments in the brief.");
  for (const [index, line] of visible.split(/\r?\n/).entries()) {
    const appendRaw = () => {
      if (section) rawSections.set(section, `${rawSections.get(section)}${rawLines[index]}\n`);
    };
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      appendRaw();
      if (
        marker &&
        marker[1][0] === fence[0] &&
        marker[1].length >= fence.length &&
        !marker[2].trim()
      )
        fence = undefined;
      continue;
    }
    if (marker) {
      appendRaw();
      fence = marker[1];
      continue;
    }
    if (line.startsWith("# ")) {
      if (title) fail("INVALID_DOCUMENT", "Keep exactly one H1 title outside code fences.");
      title = assertText(line.slice(2).trim(), "Title", 1000);
    } else if (line.startsWith("## ")) {
      section = line.slice(3).trim();
      if (sections.has(section)) fail("INVALID_DOCUMENT", `Duplicate section: ${section}.`);
      sections.set(section, "");
      rawSections.set(section, "");
    } else if (section) {
      appendRaw();
      if (
        section === "Acceptance criteria" &&
        /^\s*(?:[-*+]|\d+[.)])\s+\[[ xX]\]/.test(line) &&
        !/^- \[[ xX]\]/.test(line)
      )
        fail(
          "INVALID_DOCUMENT",
          "Use flat, top-level '- [ ]' acceptance checkboxes; nested or alternate list markers are unsupported.",
        );
      if (!/^( {4}|\t)/.test(line)) sections.set(section, `${sections.get(section)}${line}\n`);
    }
  }
  if (fence) fail("INVALID_DOCUMENT", "Close code fences in the brief.");
  if (!title || !body.trimStart().startsWith("# "))
    fail("INVALID_DOCUMENT", "The body must start with one H1 title.");
  for (const name of requiredSections(kind))
    if (!sections.has(name)) fail("INVALID_DOCUMENT", `Missing required section: ${name}.`);
  return { title, sections, rawSections };
};

const substantive = (text = "") => {
  const value = text.replace(/^\s*(?:[-*]\s*)?(?:\[[ xX]\]\s*)?/gm, "").trim();
  return (
    /[\p{L}\p{N}]/u.test(value) &&
    !/^(?:todo|tbd|n\/?a|pending|none|placeholder)[.!]?$/i.test(value)
  );
};

const requiredSections = (kind) => [
  "Objective",
  "Scope",
  ...(kind === "plan" ? ["Delivery strategy"] : []),
  "Acceptance criteria",
  "Verification",
  "Evidence",
  "Notes",
];
const SECTION_PROMPTS = {
  Objective: "State the outcome and why it matters.",
  Scope: "Define included work and explicit exclusions.",
  "Delivery strategy":
    "Define sequencing, integration and recovery; task membership is derived from task metadata.",
  "Acceptance criteria": "Write an observable success condition.",
  Verification: "Define the required proof and failure cases before starting.",
  Evidence:
    "Record actual results, dates, commands or receipts; distinguish fixtures from runtime proof.",
  Notes: "Record decisions, open questions and resumption context.",
};
export const STATUSES = ["draft", "ready", "in_progress", "blocked", "done", "cancelled"];
export const PRIORITIES = ["critical", "high", "normal", "low"];
export const TERMINAL = ["done", "cancelled"];
export const TRANSITIONS = {
  draft: ["ready", "cancelled"],
  ready: ["draft", "in_progress", "blocked", "cancelled"],
  in_progress: ["ready", "blocked", "done", "cancelled"],
  blocked: ["ready", "cancelled"],
  done: ["ready"],
  cancelled: ["ready"],
};
export const MAX_RECORD_BYTES = 1024 * 1024;
const MAX_METADATA_BYTES = 128 * 1024;
