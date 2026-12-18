import { afterEach } from "node:test";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { changeRecord, createRecord, getRecord } from "../../src/work-engine.mjs";

export const clock = () => new Date("2026-09-13T00:30:00+03:00");
export const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
export const packageJson = JSON.parse(readFileSync(join(repository, "package.json"), "utf8"));
const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true });
});

export const fixture = () => {
  const root = mkdtempSync(join(tmpdir(), "novogent-work-"));
  roots.push(root);
  mkdirSync(join(root, "docs/work/tasks"), { recursive: true });
  mkdirSync(join(root, "docs/work/plans"), { recursive: true });
  return root;
};

export const installCli = (root) => {
  const directory = join(root, "tooling/scripts/src");
  mkdirSync(directory, { recursive: true });
  for (const name of ["work-cli", "work-engine", "work-store", "work-schema", "work-index"])
    copyFileSync(
      join(repository, `tooling/scripts/src/${name}.mjs`),
      join(directory, `${name}.mjs`),
    );
  mkdirSync(join(root, "node_modules"));
  const require = createRequire(import.meta.url);
  symlinkSync(
    dirname(require.resolve("yaml/package.json")),
    join(root, "node_modules/yaml"),
    "dir",
  );
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "work-fixture",
      private: true,
      packageManager: packageJson.packageManager,
      scripts: Object.fromEntries(
        ["work", "work:check", "task:create", "plan:create"].map((name) => [
          name,
          packageJson.scripts[name],
        ]),
      ),
    }),
  );
  return join(directory, "work-cli.mjs");
};

export const cli = (root, args, options = {}) =>
  spawnSync(process.execPath, [join(root, "tooling/scripts/src/work-cli.mjs"), ...args], {
    cwd: root,
    encoding: "utf8",
    timeout: 15000,
    ...options,
  });
export const create = (root, options = {}) =>
  createRecord({
    root,
    kind: "task",
    name: "Sample",
    actor: "session-a",
    now: clock,
    ...options,
  });
export const edit = (root, record, options = {}) =>
  changeRecord({
    root,
    id: record.id,
    expect: record.hash,
    actor: "session-a",
    now: clock,
    ...options,
  });
export const transition = (root, record, to, options = {}) =>
  edit(root, record, { to, ...options });
export const get = (root, record) => getRecord({ root, id: record.id });
export const brief = (title = "Sample", kind = "task", checked = false, evidence = "") => `
# ${title}

## Objective

Deliver stock alerts to the operator.

## Scope

Include stock changes and exclude supplier imports.
${kind === "plan" ? "\n## Delivery strategy\n\nBuild the shared contract, wire its consumer, then verify integration and recovery.\n" : ""}
## Acceptance criteria

- [${checked ? "x" : " "}] An operator receives one alert when stock crosses the threshold.

## Verification

Exercise the event consumer with duplicate events and a rejected payload.

## Evidence

${evidence}

## Notes

No external provider delivery is claimed.
`;
export const readyTask = (root, options = {}) => {
  const task = create(root, options);
  return transition(root, edit(root, task, { body: brief(task.title) }), "ready");
};
export const finishTask = (root, task) => {
  const active = transition(root, get(root, task), "in_progress");
  const proved = edit(root, active, {
    body: brief(
      task.title,
      "task",
      true,
      "2026-09-12: consumer fixture passed duplicate and invalid-payload cases.",
    ),
  });
  return transition(root, proved, "done");
};
