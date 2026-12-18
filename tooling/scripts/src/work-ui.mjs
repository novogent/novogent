#!/usr/bin/env node
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { changeRecord, createRecord, getRecord, viewRecords } from "./work-engine.mjs";
import {
  assertId,
  criteria,
  fail,
  MAX_RECORD_BYTES,
  needsReason,
  PRIORITIES,
  STATUSES,
  TRANSITIONS,
} from "./work-schema.mjs";
import { renderSequence, sequence, sequencePath } from "./work-sequence.mjs";
import { inspectLock, readStore, repositoryRoot } from "./work-store.mjs";

const assets = join(fileURLToPath(new URL(".", import.meta.url)), "work-ui");
const STATIC = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/app.css": ["app.css", "text/css; charset=utf-8"],
};
const STATUS_BY_CODE = {
  NOT_FOUND: 404,
  STALE_RECORD: 409,
  OWNER_CONFLICT: 409,
  WORK_LOCKED: 423,
  UNAUTHORIZED: 401,
  FORBIDDEN_HOST: 403,
};

/**
 * Local browser UI over the work store. Every write goes through the work
 * engine, so hashes, history, ownership and frozen sections stay enforced;
 * the server binds to loopback and requires the launch token on every API call.
 */
export const createWorkUi = ({
  root = repositoryRoot,
  actor = "maintainer",
  token = randomBytes(24).toString("hex"),
  now,
  pollMs = 1000,
} = {}) => {
  const clients = new Set();
  let timer;
  let poller;
  let seen = "";
  const broadcast = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const client of clients) client.write("event: change\ndata: {}\n\n");
    }, 150);
  };
  const expected = Buffer.from(token);
  const authorized = (value) => {
    const given = Buffer.from(String(value ?? ""));
    return given.length === expected.length && timingSafeEqual(given, expected);
  };
  const marked = createRequire(import.meta.url).resolve("marked");

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const send = (status, payload) => {
      response.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      });
      response.end(JSON.stringify(payload));
    };
    try {
      const port = server.address().port;
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(request.headers.host))
        fail("FORBIDDEN_HOST", "Open the UI through 127.0.0.1 or localhost.");
      if (
        request.method === "GET" &&
        (STATIC[url.pathname] || url.pathname === "/vendor/marked.js")
      ) {
        const [file, type] = STATIC[url.pathname] ?? [marked, "text/javascript; charset=utf-8"];
        response.writeHead(200, {
          "content-type": type,
          "cache-control": "no-store",
          "content-security-policy":
            "default-src 'self'; img-src 'self' https: data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
          "x-content-type-options": "nosniff",
        });
        response.end(readFileSync(file === marked ? file : join(assets, file)));
        return;
      }
      if (!url.pathname.startsWith("/api/")) fail("NOT_FOUND", "No such page.");
      const events = request.method === "GET" && url.pathname === "/api/events";
      if (!authorized(events ? url.searchParams.get("token") : request.headers["x-work-token"]))
        fail("UNAUTHORIZED", "Open the UI with the link printed by pnpm work:ui.");
      if (events) {
        response.writeHead(200, {
          "content-type": "text/event-stream",
          "cache-control": "no-store",
          connection: "keep-alive",
        });
        response.write("retry: 2000\n\n");
        clients.add(response);
        request.on("close", () => clients.delete(response));
        return;
      }
      if (request.method === "GET" && url.pathname === "/api/state")
        return send(200, { ok: true, data: state(root, actor) });
      const match = /^\/api\/records\/([a-z0-9]{8})(?:\/(edit|transition))?$/.exec(url.pathname);
      if (request.method === "GET" && match && !match[2])
        return send(200, { ok: true, data: getRecord({ root, id: match[1] }) });
      if (request.method !== "POST") fail("NOT_FOUND", "No such endpoint.");
      if (!/^application\/json\b/.test(request.headers["content-type"] ?? ""))
        fail("INVALID_REQUEST", "Send JSON.");
      const input = await readJson(request);
      const at = now ? { now } : {};
      let record;
      if (url.pathname === "/api/records")
        record = createRecord({
          root,
          kind: input.kind,
          name: input.name,
          actor: input.actor,
          priority: priority(input.priority ?? "normal"),
          plan: input.kind === "task" ? optionalId(input.plan) : null,
          dependsOn: ids(input.dependsOn ?? []),
          ...at,
        });
      else if (match?.[2] === "transition")
        record = changeRecord({
          root,
          id: match[1],
          actor: input.actor,
          expect: input.expect,
          to: status(input.to),
          reason: optionalText(input.reason),
          ...at,
        });
      else if (match?.[2] === "edit")
        record = changeRecord({
          root,
          id: match[1],
          actor: input.actor,
          expect: input.expect,
          body: body(input.body),
          priority: input.priority === undefined ? undefined : priority(input.priority),
          plan: input.plan === undefined ? undefined : optionalId(input.plan),
          dependsOn: input.dependsOn === undefined ? undefined : ids(input.dependsOn),
          reason: optionalText(input.reason),
          ...at,
        });
      else fail("NOT_FOUND", "No such endpoint.");
      syncSequence(root);
      broadcast();
      return send(200, { ok: true, data: record });
    } catch (error) {
      send(STATUS_BY_CODE[error.code] ?? (error.code ? 422 : 500), {
        ok: false,
        error: { code: error.code ?? "WORK_ERROR", message: error.message },
      });
    }
  });

  // Polling instead of fs.watch: macOS caps FSEvents streams system-wide, so a
  // watcher fails with EMFILE on machines already running many dev watchers.
  server.on("listening", () => {
    seen = signature(root);
    poller = setInterval(() => {
      if (!clients.size) return;
      let next;
      try {
        next = signature(root);
      } catch {
        return;
      }
      if (next !== seen) {
        seen = next;
        broadcast();
      }
    }, pollMs);
    poller.unref();
  });
  const close = () => {
    clearTimeout(timer);
    clearInterval(poller);
    for (const client of clients) client.end();
    return new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  };
  return { server, token, close };
};

const state = (root, actor) => {
  const base = {
    actor,
    repository: basename(realpathSync(root)),
    statuses: STATUSES,
    priorities: PRIORITIES,
    locked: inspectLock(root).held,
  };
  let records;
  try {
    records = readStore(root);
  } catch (error) {
    return {
      ...base,
      store: { valid: false, code: error.code, message: error.message },
      records: [],
      steps: [],
    };
  }
  const parsed = new Map(records.map((record) => [record.id, record]));
  const dependents = new Map();
  for (const record of records)
    for (const id of record.metadata.dependsOn)
      dependents.set(id, [...(dependents.get(id) ?? []), record.id]);
  const steps = sequence(records).map(({ step, tasks }) => ({
    step,
    tasks: tasks.map((task) => task.id),
  }));
  const stepOf = new Map(steps.flatMap(({ step, tasks }) => tasks.map((id) => [id, step])));
  return {
    ...base,
    store: { valid: true },
    steps,
    records: viewRecords(records).map(({ body, history, ...view }) => {
      const record = parsed.get(view.id);
      const items = criteria(record);
      const last = history.at(-1);
      return {
        ...view,
        createdAt: history[0].at,
        updatedAt: last.at,
        updatedBy: last.actor,
        excerpt: excerpt(record.sections.get("Objective")),
        acceptance: {
          done: items.filter((item) => item.checked).length,
          total: items.length,
        },
        words: body.split(/\s+/).filter(Boolean).length,
        bytes: Buffer.byteLength(record.source),
        dependents: (dependents.get(view.id) ?? []).sort(),
        step: stepOf.get(view.id) ?? null,
        next: TRANSITIONS[view.status].map((to) => ({
          to,
          reason: needsReason(view.status, to),
        })),
      };
    }),
  };
};

/** Names, sizes and modification times of every work file; changes whenever a record, the lock or the sequence changes. */
const signature = (root) =>
  ["docs/work", "docs/work/tasks", "docs/work/plans"]
    .flatMap((directory) =>
      readdirSync(join(root, directory)).map((name) => {
        try {
          const stat = statSync(join(root, directory, name));
          return `${directory}/${name}:${stat.size}:${stat.mtimeMs}`;
        } catch {
          return `${directory}/${name}:gone`;
        }
      }),
    )
    .sort()
    .join("\n");

/** Keeps docs/work/sequence.md in step with the graph, as `pnpm work:sequence --write` would. */
const syncSequence = (root) => {
  const file = join(root, sequencePath);
  const next = renderSequence(readStore(root));
  let current = "";
  try {
    current = readFileSync(file, "utf8");
  } catch {}
  if (current !== next) writeFileSync(file, next);
};

const excerpt = (text = "") =>
  text
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/[`*_>#[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);

const readJson = async (request) => {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_RECORD_BYTES * 2) fail("INVALID_REQUEST", "Request is too large.");
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {}
  fail("INVALID_REQUEST", "Send a JSON object.");
};
const priority = (value) =>
  PRIORITIES.includes(value)
    ? value
    : fail("INVALID_PRIORITY", `Priority must be ${PRIORITIES.join(", ")}.`);
const status = (value) =>
  STATUSES.includes(value)
    ? value
    : fail("INVALID_STATUS", `Status must be ${STATUSES.join(", ")}.`);
const optionalId = (value) => (value === null ? null : assertId(value));
const ids = (value) =>
  Array.isArray(value)
    ? value.map(assertId)
    : fail("INVALID_DEPENDENCIES", "dependsOn must be a list of IDs.");
const optionalText = (value) =>
  value === undefined || value === null || value === "" ? undefined : value;
const body = (value) => {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || Buffer.byteLength(value) > MAX_RECORD_BYTES)
    fail("INVALID_BODY", "Body must be Markdown text under 1 MiB.");
  return value;
};

const main = () => {
  const { values } = parseArgs({
    options: {
      port: { type: "string", default: "4317" },
      actor: { type: "string", default: "maintainer" },
      help: { type: "boolean" },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.help) {
    process.stdout.write(
      "Usage: pnpm work:ui [--port 4317] [--actor maintainer]\nServes a local editor for docs/work plans and tasks on 127.0.0.1. Writes go through the work engine; --actor is the default history actor, changeable in the UI.\n",
    );
    return;
  }
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    fail("INVALID_PORT", "Port must be 0-65535.");
  const { server, token, close } = createWorkUi({ actor: values.actor });
  server.on("error", (error) => {
    process.stderr.write(
      `work:ui: ${error.code === "EADDRINUSE" ? `port ${port} is in use; pass --port` : error.message}\n`,
    );
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () => {
    process.stdout.write(
      `Work records UI: http://127.0.0.1:${server.address().port}/#token=${token}\n`,
    );
  });
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () => close().then(() => process.exit(0)));
};

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`work:ui: ${error.message}\n`);
    process.exitCode = 1;
  }
}
