import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test } from "@playwright/test";

import { budgets, surfaceIds } from "../../src/perf/budgets.ts";
import {
  describeBreaches,
  describeWeights,
  measureBundle,
  parseChunk,
} from "../../src/perf/bundle.ts";
import { checkCoverage, describeCoverage } from "../../src/perf/coverage.ts";
import { parseRouteTree, readRouteTree, routeChain } from "../../src/perf/route-tree.ts";
import { totalBlockingTime, vitalBreaches } from "../../src/perf/vitals.ts";
import { cacheDir, repository } from "../../src/paths.ts";
import { readPngText, stampPng } from "../../src/stamp.ts";

// The checks of `pnpm perf:check`: every route in the web app's generated
// route tree has exactly one budget family, and an existing production build
// stays inside its byte ceilings. The rest check the harness on fixed inputs.

for (const surfaceId of surfaceIds) {
  const surface = budgets[surfaceId];

  test(`${surfaceId}: every route has one budget family`, () => {
    const tree = readRouteTree(resolve(repository, surface.routeTree));
    const problems = describeCoverage(
      surfaceId,
      checkCoverage(tree.destinations, surface.families),
    );
    expect(problems, problems.join("\n")).toEqual([]);
  });

  test(`${surfaceId}: every measured family has a first-visit LCP ceiling`, () => {
    const missing = surface.families
      .filter((family) => family.samples.length > 0 && !family.coldLcp)
      .map((family) => `${surfaceId}: family ${family.id} has samples but no coldLcp`);
    expect(missing, missing.join("\n")).toEqual([]);
  });

  test(`${surfaceId}: built JavaScript stays inside its byte ceilings`, async () => {
    const info = test.info();
    const tree = readRouteTree(resolve(repository, surface.routeTree));
    const report = measureBundle(repository, surface, tree);
    if (!report) {
      const reason = `unmeasured: ${surface.app}/dist holds no build. perf:check never builds; run \`pnpm --filter ${surface.app.split("/")[1]} build\` and rerun pnpm perf:check`;
      info.annotations.push({ type: "unmeasured", description: reason });
      console.warn(`${surfaceId}: ${reason}`);
      test.skip(true, reason);
      return;
    }
    const directory = resolve(cacheDir, "perf", surfaceId);
    mkdirSync(directory, { recursive: true });
    const file = resolve(directory, "bundle.json");
    writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
    await info.attach("bundle", { path: file, contentType: "application/json" });
    console.log(`${describeWeights(surfaceId, report).join("\n")}\n(build from ${report.builtAt})`);
    const breaches = describeBreaches(surfaceId, report);
    expect(breaches, breaches.join("\n")).toEqual([]);
  });
}

const fixtureTree = `
export interface FileRoutesById {
  __root__: typeof rootRouteImport
  '/_auth': typeof AuthRouteRouteWithChildren
  '/login': typeof LoginRoute
  '/_auth/': typeof AuthIndexRoute
  '/_auth/bots/$botId': typeof AuthBotsBotIdRoute
}
export interface FileRoutesByTo {
  '/login': typeof LoginRoute
  '/': typeof AuthIndexRoute
  '/bots/$botId': typeof AuthBotsBotIdRoute
}
`;

test("a route without a family is named, as is a pattern without a route", () => {
  const tree = parseRouteTree(fixtureTree, "routeTree.gen.ts");
  expect(tree.destinations).toEqual(["/login", "/", "/bots/$botId"]);
  const family = (id: string, routes: string[]) => ({
    id,
    description: "",
    routes,
    session: "signed-in" as const,
    samples: [],
  });
  const report = checkCoverage(tree.destinations, [
    family("entry", ["/login", "/", "/settings"]),
    family("bots", ["/bots/*", "/"]),
  ]);
  expect(report.uncovered).toEqual([]);
  expect(report.ambiguous).toEqual([{ destination: "/", families: ["entry", "bots"] }]);
  expect(report.unmatched).toEqual([{ family: "entry", pattern: "/settings" }]);
  expect(
    describeCoverage("web", checkCoverage(tree.destinations, [family("entry", ["/login"])])),
  ).toEqual([
    "web: route / has no budget family; add it to a family's routes in tooling/e2e/src/perf/budgets.ts",
    "web: route /bots/$botId has no budget family; add it to a family's routes in tooling/e2e/src/perf/budgets.ts",
  ]);
});

test("a route's chain is its layouts and itself, never the root", () => {
  const ids = ["__root__", "/_auth", "/login", "/_auth/", "/_auth/bots/$botId"];
  expect(routeChain("/_auth/", ids)).toEqual(["/_auth", "/_auth/"]);
  expect(routeChain("/_auth/bots/$botId", ids)).toEqual(["/_auth", "/_auth/bots/$botId"]);
  expect(routeChain("/login", ids)).toEqual(["/login"]);
});

// Minified the way the web build emits route definitions: the route id call,
// then an options object whose component is a lazy dynamic import.
const entryChunk = `
import { t as e } from "./shared-1.js";
import "./chat-route-2.js";
var a = p(\`/_auth\`)({ component: g(() => m(() => import(\`./layout-3.js\`), __vite__mapDeps([0])), \`component\`), beforeLoad: async () => {} }),
  b = p(\`/login\`)({ component: g(() => m(() => import(\`./login-4.js\`), __vite__mapDeps([1])), \`component\`) }),
  c = p(\`/_auth/\`)({ component: g(() => m(() => import(\`./roster-5.js\`), __vite__mapDeps([2])), \`component\`) });
fetch(\`/rpc\`).then(() => import("./lazy-elsewhere-6.js"));
`;
const chatRouteChunk = `
import { t as s } from "./shared-1.js";
var G = I(\`/_auth/bots/$botId\`)({ component: L(() => W(() => import(\`./chat-7.js\`), __vite__mapDeps([0])), \`component\`) });
export { G as t };
`;

test("route definitions and their lazy chunks are read from minified chunks", () => {
  const entry = parseChunk(entryChunk, "assets/index-0.js");
  expect(entry.imports).toEqual(["assets/shared-1.js", "assets/chat-route-2.js"]);
  expect([...entry.routes]).toEqual([
    ["/_auth", ["assets/layout-3.js"]],
    ["/login", ["assets/login-4.js"]],
    ["/_auth/", ["assets/roster-5.js"]],
  ]);
  expect([...parseChunk(chatRouteChunk, "assets/chat-route-2.js").routes]).toEqual([
    ["/_auth/bots/$botId", ["assets/chat-7.js"]],
  ]);
});

test("a build is weighed per route over its shell, and a stale build is refused", () => {
  const root = mkdtempSync(join(tmpdir(), "perf-bundle-"));
  try {
    const assets = join(root, "apps/web/dist/assets");
    mkdirSync(assets, { recursive: true });
    writeFileSync(
      join(root, "apps/web/dist/index.html"),
      '<script type="module" crossorigin src="/assets/runtime-9.js"></script><script type="module" crossorigin src="/assets/index-0.js"></script>',
    );
    // Random bytes keep the gzipped size close to the raw size.
    const chunk = (name: string, source: string, padding: number) =>
      writeFileSync(join(assets, name), `${source}\n//${randomBytes(padding).toString("base64")}`);
    chunk("index-0.js", entryChunk, 3000);
    chunk("shared-1.js", "export const t = 1;", 1000);
    chunk("chat-route-2.js", chatRouteChunk, 100);
    chunk("layout-3.js", "export {};", 10);
    chunk("login-4.js", 'import "./shared-1.js";', 20_000);
    chunk("roster-5.js", 'import "./widget-8.js";', 500);
    chunk("lazy-elsewhere-6.js", "export {};", 10);
    chunk("chat-7.js", 'import "./widget-8.js";', 500);
    chunk("widget-8.js", "export {};", 2000);
    chunk("runtime-9.js", "export {};", 100);
    chunk("catalog-en-10.js", "export {};", 900);
    chunk("catalog-tr-11.js", 'import "./shared-1.js";', 1000);
    const tree = parseRouteTree(fixtureTree, "routeTree.gen.ts");
    const report = measureBundle(root, budgets.web, tree);
    // The heavier catalog joins the shell; the code it shares with the shell is counted once.
    expect(report?.shell.files.map((file) => file.file)).toEqual([
      "assets/chat-route-2.js",
      "assets/index-0.js",
      "assets/runtime-9.js",
      "assets/shared-1.js",
      "assets/catalog-tr-11.js",
    ]);
    expect(
      report?.routes.map((route) => [route.label, route.files.map((file) => file.file)]),
    ).toEqual([
      ["sign-in /login", ["assets/login-4.js"]],
      ["roster /", ["assets/layout-3.js", "assets/roster-5.js", "assets/widget-8.js"]],
      ["chat /bots/$botId", ["assets/chat-7.js", "assets/layout-3.js", "assets/widget-8.js"]],
    ]);
    const breaches = report ? describeBreaches("web", report) : [];
    expect(breaches).toHaveLength(0);

    writeFileSync(join(assets, "chat-route-2.js"), "export {};");
    expect(() => measureBundle(root, budgets.web, tree)).toThrow(
      /defines no route \/_auth\/bots\/\$botId: the build is older than the route tree/,
    );
    expect(measureBundle(join(root, "missing"), budgets.web, tree)).toBeUndefined();

    writeFileSync(join(assets, "chat-route-2.js"), chatRouteChunk);
    rmSync(join(assets, "catalog-en-10.js"));
    rmSync(join(assets, "catalog-tr-11.js"));
    expect(() => measureBundle(root, budgets.web, tree)).toThrow(
      /holds no catalog-<language> chunk/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("blocking time counts only the part of a long task after first paint", () => {
  expect(
    totalBlockingTime(
      [
        { start: 0, duration: 300 },
        { start: 400, duration: 120 },
        { start: 600, duration: 40 },
      ],
      200,
    ),
  ).toBe(50 + 70);
});

test("a breached vital names the value, the ceiling and the criterion", () => {
  const run = (lcp: number) => ({
    lcp,
    cls: 0.01,
    tbt: 10,
    fcp: 400,
    ttfb: 50,
    development: false,
  });
  const ceilings = budgets.web.vitals;
  expect(vitalBreaches("web roster /", [run(1000), run(2000)], ceilings)).toEqual([]);
  expect(vitalBreaches("web roster /", [run(2400), run(3100), run(9000)], ceilings)).toEqual([
    `web roster /: LCP 3100 ms (median of 3: 2400 ms, 3100 ms, 9000 ms) > ceiling 2500 ms (${ceilings.lcp.criterion})`,
  ]);
});

test("a capture's stamp is carried inside its PNG", () => {
  // The smallest valid PNG: one transparent pixel.
  const pixel = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  );
  const stamped = stampPng(pixel, "novogent-evidence", '{"head":"abc1234","dirtyPaths":3}');
  expect(readPngText(stamped)).toEqual({
    "novogent-evidence": '{"head":"abc1234","dirtyPaths":3}',
  });
  expect(stamped.subarray(stamped.length - 12).toString("latin1", 4, 8)).toBe("IEND");
});
