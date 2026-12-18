import { randomInt } from "node:crypto";
import { relative, sep } from "node:path";
import {
  assertId,
  assertText,
  childIndex,
  createBody,
  fail,
  needsReason,
  normalizeName,
  parseRecord,
  PRIORITIES,
  readyReasons,
  serializeRecord,
  TERMINAL,
  TRANSITIONS,
  validateGraph,
} from "./work-schema.mjs";
import {
  assertSnapshot,
  digest,
  publishRecord,
  readStore,
  scanStore,
  withWorkLock,
} from "./work-store.mjs";

export const createRecord = ({
  root,
  kind,
  name,
  actor = "unspecified",
  priority = "normal",
  plan = null,
  dependsOn = [],
  now = () => new Date(),
  generateId = randomId,
} = {}) => {
  if (!["task", "plan"].includes(kind)) fail("INVALID_KIND", "Kind must be task or plan.");
  if (kind === "plan" && plan !== null)
    fail("INVALID_PLAN", "Plans cannot belong to other plans; use plan dependencies.");
  const { title, slug } = normalizeName(name);
  assertText(actor, "Actor", 120);
  const at = now().toISOString();
  const metadata = {
    schemaVersion: 1,
    status: "draft",
    priority,
    owner: null,
    dependsOn,
    ...(kind === "task" ? { plan } : {}),
    reason: null,
    history: [{ at, actor, action: "create", from: null, to: "draft", reason: null }],
  };
  return withWorkLock(root, (store, assertOwnership) => {
    const records = scanStore(store);
    if (plan !== null) {
      const parent = records.find((record) => record.id === plan);
      if (parent && parent.metadata.status !== "draft")
        fail("SCOPE_LOCKED", "Return a plan to draft before adding tasks to its scope.");
    }
    const ids = new Set(records.map((record) => record.id));
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const id = assertId(generateId());
      if (ids.has(id)) continue;
      const path = `${relative(store.repository, store.directories[kind]).split(sep).join("/")}/${at.slice(0, 10)}-${slug}-${id}.md`;
      const source = serializeRecord(metadata, createBody(title, kind));
      const candidate = parseRecord(path, kind, source);
      validateGraph([...records, candidate]);
      publishRecord(store, path, source, {
        create: true,
        verify: () => {
          assertSnapshot(store, records);
          assertOwnership();
        },
      });
      return publicRecord(
        { ...candidate, hash: digest(source) },
        viewContext([...records, candidate]),
      );
    }
    fail("ID_EXHAUSTED", "Could not generate an unused record ID. Retry creation.");
  });
};

export const changeRecord = ({
  root,
  id,
  actor,
  expect,
  to,
  reason,
  body,
  priority,
  plan,
  dependsOn,
  now = () => new Date(),
}) => {
  assertId(id);
  assertText(actor, "Actor", 120);
  if (!/^[a-f0-9]{64}$/.test(expect ?? ""))
    fail("EXPECTED_HASH_REQUIRED", "Provide --expect with the SHA-256 hash from work show --json.");
  if (reason !== undefined) assertText(reason, "Reason");
  return withWorkLock(root, (store, assertOwnership) => {
    const records = scanStore(store);
    const record = records.find((entry) => entry.id === id);
    if (!record) fail("NOT_FOUND", `No record has ID ${id}.`);
    if (record.hash !== expect)
      fail("STALE_RECORD", `${id}: the file changed; reread it before updating.`);
    const current = record.metadata;
    if (current.owner && current.owner !== actor)
      fail("OWNER_CONFLICT", `${id}: owned by ${current.owner}; that owner must release it.`);
    const next = structuredClone(current);
    if (to !== undefined) {
      if ([body, priority, plan, dependsOn].some((value) => value !== undefined))
        fail("INVALID_OPERATION", "Transition and edit are separate operations.");
      if (!TRANSITIONS[current.status].includes(to))
        fail("INVALID_TRANSITION", `${current.status} cannot transition to ${to}.`);
      if (needsReason(current.status, to) && reason === undefined)
        fail(
          "REASON_REQUIRED",
          "Provide --reason for blocking, cancellation, release or reopening.",
        );
      next.status = to;
      next.owner = to === "in_progress" ? actor : null;
      next.reason = ["blocked", "cancelled"].includes(to) ? reason : null;
    } else {
      if (TERMINAL.includes(current.status))
        fail("TERMINAL_RECORD", "Reopen a terminal record before editing its scope or evidence.");
      if ([body, priority, plan, dependsOn, reason].every((value) => value === undefined))
        fail("EMPTY_EDIT", "Specify at least one edit.");
      if (priority !== undefined) next.priority = priority;
      if (dependsOn !== undefined) {
        if (current.status !== "draft")
          fail("SCOPE_LOCKED", "Return to draft before changing dependencies.");
        next.dependsOn = dependsOn;
      }
      if (plan !== undefined) {
        if (record.kind !== "task") fail("INVALID_PLAN", "Only tasks have plan membership.");
        if (current.status !== "draft")
          fail("SCOPE_LOCKED", "Return a task to draft before changing plan membership.");
        for (const planId of [current.plan, plan].filter(Boolean)) {
          const parent = records.find((entry) => entry.id === planId);
          if (parent && parent.metadata.status !== "draft")
            fail("SCOPE_LOCKED", "Return affected plans to draft before moving a task.");
        }
        next.plan = plan;
      }
      if (reason !== undefined) {
        if (current.status !== "blocked")
          fail("INVALID_REASON", "An edit reason updates only the current blocker.");
        next.reason = reason;
      }
    }
    const at = now().toISOString();
    next.history.push({
      at,
      actor,
      action: to === undefined ? "edit" : "transition",
      from: current.status,
      to: next.status,
      reason: next.reason ?? reason ?? null,
    });
    const source = serializeRecord(next, body ?? record.body, record.document);
    const candidate = parseRecord(record.path, record.kind, source);
    if (body !== undefined && current.status !== "draft") {
      for (const section of [
        "Objective",
        "Scope",
        "Acceptance criteria",
        "Verification",
        ...(record.kind === "plan" ? ["Delivery strategy"] : []),
      ]) {
        const normalize = (text) => text.replace(/^- \[[ xX]\]/gm, "- [ ]").trim();
        if (
          normalize(record.rawSections.get(section)) !==
          normalize(candidate.rawSections.get(section))
        )
          fail(
            "SCOPE_LOCKED",
            `Return to draft before changing ${section}; completion cannot lower the agreed proof floor.`,
          );
      }
    }
    const updated = records.map((entry) => (entry.id === id ? candidate : entry));
    validateGraph(updated);
    publishRecord(store, record.path, source, {
      create: false,
      verify: () => {
        assertSnapshot(store, records);
        assertOwnership();
      },
    });
    return publicRecord({ ...candidate, hash: digest(source) }, viewContext(updated));
  });
};

export const queryRecords = ({ root, kind, status, plan, owner, ready = false } = {}) => {
  const records = readStore(root);
  const context = viewContext(records);
  return records
    .filter(
      (record) =>
        (!kind || record.kind === kind) &&
        (!status || record.metadata.status === status) &&
        (!plan || record.metadata.plan === plan) &&
        (!owner || record.metadata.owner === owner) &&
        (!ready || readyReasons(record, context.byId).length === 0),
    )
    .sort(
      (a, b) =>
        PRIORITIES.indexOf(a.metadata.priority) - PRIORITIES.indexOf(b.metadata.priority) ||
        a.path.localeCompare(b.path, "en"),
    )
    .map((record) => {
      const { body: _body, history: _history, ...summary } = publicRecord(record, context);
      return summary;
    });
};

export const getRecord = ({ root, id }) => {
  assertId(id);
  const records = readStore(root);
  const record = records.find((entry) => entry.id === id);
  if (!record) fail("NOT_FOUND", `No record has ID ${id}.`);
  return publicRecord(record, viewContext(records));
};

/** Public views of already-read records, with body, history, readiness and plan progress; for readers that need the whole store at once. */
export const viewRecords = (records) => {
  const context = viewContext(records);
  return records.map((record) => publicRecord(record, context));
};

const viewContext = (records) => ({
  byId: new Map(records.map((record) => [record.id, record])),
  children: childIndex(records),
});
const publicRecord = (record, { byId, children }) => {
  const members = record.kind === "plan" ? (children.get(record.id) ?? []) : [];
  const waitingOn = readyReasons(record, byId);
  return {
    id: record.id,
    kind: record.kind,
    date: record.date,
    path: record.path,
    title: record.title,
    hash: record.hash,
    ...record.metadata,
    body: record.body,
    ready: waitingOn.length === 0,
    waitingOn,
    ...(record.kind === "plan"
      ? {
          tasks: members.map((member) => member.id).sort(),
          progress: {
            total: members.length,
            done: members.filter((member) => member.metadata.status === "done").length,
            cancelled: members.filter((member) => member.metadata.status === "cancelled").length,
            open: members.filter((member) => !TERMINAL.includes(member.metadata.status)).length,
          },
        }
      : {}),
  };
};
const randomId = () =>
  Array.from({ length: 8 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[randomInt(36)]).join("");
