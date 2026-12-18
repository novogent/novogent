import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { checkDependencies } from "../src/check-dependencies.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const command = JSON.parse(readFileSync(join(repository, "package.json"), "utf8")).scripts[
  "deps:check"
];
const [runtime, script] = command.split(" ");

const workspaceYaml = `packages:
  - apps/*
  - packages/**

catalog:
  zod: 4.0.0
  dayjs: 1.11.0

catalogs:
  react19:
    react: ^19.0.0
`;

function workspace({ manifests, baseline } = {}) {
  const root = mkdtempSync(join(tmpdir(), "deps-check-"));
  writeFileSync(join(root, "pnpm-workspace.yaml"), workspaceYaml);
  for (const [path, manifest] of Object.entries(manifests ?? {})) {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), `${JSON.stringify(manifest, null, 2)}\n`);
  }
  if (baseline) {
    mkdirSync(join(root, "tooling/scripts"), { recursive: true });
    writeFileSync(
      join(root, "tooling/scripts/dependency-baseline.json"),
      `${JSON.stringify(baseline, null, 2)}\n`,
    );
  }
  return root;
}

const cleanManifests = {
  "apps/web/package.json": {
    name: "web",
    dependencies: {
      zod: "catalog:",
      react: "catalog:react19",
      ui: "workspace:*",
    },
    peerDependencies: { typescript: ">=5" },
  },
  "packages/tools/notes/package.json": {
    name: "notes",
    devDependencies: { dayjs: "catalog:" },
  },
  "packages/tools/notes/node_modules/stray/package.json": {
    name: "stray",
    dependencies: { left: "1.0.0" },
  },
};

test("accepts catalog and workspace specifiers, ignores peers and node_modules", () => {
  const root = workspace({ manifests: cleanManifests });
  try {
    const result = checkDependencies(root);
    assert.deepEqual(result.errors, []);
    assert.equal(result.summary.manifests, 2);
    assert.equal(result.summary.dependencies, 4);
    assert.equal(result.summary.exceptions, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("refuses a version outside the catalog and names the pinned catalog version", () => {
  const root = workspace({
    manifests: {
      ...cleanManifests,
      "apps/desktop/package.json": {
        name: "desktop",
        dependencies: { dayjs: "1.11.0", nuqs: "^2.0.0" },
      },
    },
  });
  try {
    const result = checkDependencies(root);
    assert.equal(result.errors.length, 2);
    assert.match(
      result.errors[0],
      /apps\/desktop\/package\.json: dependencies\.dayjs is "1\.11\.0" instead of "catalog:" \(the default catalog pins dayjs at 1\.11\.0\)/,
    );
    assert.match(
      result.errors[1],
      /dependencies\.nuqs is "\^2\.0\.0" instead of "catalog:"; add or reuse/,
    );
    assert.match(result.errors[1], /AGENTS\.md "Buy before build, in this order"/);
    assert.deepEqual(result.candidates, [
      "apps/desktop/package.json dependencies dayjs 1.11.0",
      "apps/desktop/package.json dependencies nuqs ^2.0.0",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("baseline suppresses only an exactly matching entry and reports stale ones", () => {
  const manifests = {
    ...cleanManifests,
    "apps/desktop/package.json": {
      name: "desktop",
      dependencies: { nuqs: "^2.0.0" },
    },
  };
  const exact = workspace({
    manifests,
    baseline: ["apps/desktop/package.json dependencies nuqs ^2.0.0"],
  });
  const drifted = workspace({
    manifests,
    baseline: [
      "apps/desktop/package.json dependencies nuqs ^1.0.0",
      "packages/gone/package.json dependencies left 1.0.0",
    ],
  });
  try {
    const kept = checkDependencies(exact);
    assert.deepEqual(kept.errors, []);
    assert.equal(kept.summary.exceptions, 1);

    const result = checkDependencies(drifted);
    assert.equal(result.errors.length, 3);
    assert.match(result.errors[0], /dependencies\.nuqs is "\^2\.0\.0" instead of "catalog:"/);
    assert.match(
      result.errors[1],
      /stale entry "apps\/desktop\/package\.json dependencies nuqs \^1\.0\.0"/,
    );
    assert.match(
      result.errors[2],
      /stale entry "packages\/gone\/package\.json dependencies left 1\.0\.0"/,
    );
  } finally {
    rmSync(exact, { recursive: true, force: true });
    rmSync(drifted, { recursive: true, force: true });
  }
});

test("refuses a catalog reference that the workspace file does not define", () => {
  const root = workspace({
    manifests: {
      "apps/web/package.json": {
        name: "web",
        dependencies: { react: "catalog:react18", lodash: "catalog:" },
      },
    },
  });
  try {
    const result = checkDependencies(root);
    assert.equal(result.errors.length, 2);
    assert.match(
      result.errors[0],
      /uses catalog:react18, but pnpm-workspace\.yaml defines no catalog named "react18"/,
    );
    assert.match(
      result.errors[1],
      /dependencies\.lodash uses catalog:, but that catalog does not list lodash/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("checks the root manifest as a workspace project", () => {
  const root = workspace({ manifests: cleanManifests });
  try {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({ name: "root", devDependencies: { zod: "catalog:", turbo: "^2.0.0" } }),
    );
    const result = checkDependencies(root);
    assert.equal(result.summary.manifests, 3);
    assert.deepEqual(result.candidates, ["package.json devDependencies turbo ^2.0.0"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the CLI exits non-zero with the violations on stderr", () => {
  const root = workspace({
    manifests: {
      "apps/web/package.json": { name: "web", dependencies: { left: "1.0.0" } },
    },
  });
  try {
    const run = spawnSync(runtime, [script, "--root", root], {
      cwd: repository,
      encoding: "utf8",
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /dependencies\.left is "1\.0\.0" instead of "catalog:"/);
    assert.equal(run.stdout, "");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the repository's manifests pass with the committed baseline", () => {
  const run = spawnSync(runtime, [script], {
    cwd: repository,
    encoding: "utf8",
  });
  assert.equal(run.status, 0, run.stderr);
  assert.match(
    run.stdout,
    /^Valid: \d+ dependencies across \d+ manifests use the catalog, \d+ baseline exceptions remain\.\n$/,
  );
});
