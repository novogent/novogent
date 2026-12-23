import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { developmentPaths, inspectDevelopmentHome } from "../src/dev-hermes.mjs";

const config = `model:
  provider: novogent-fake
  default: novogent-fake-1
providers:
  novogent-fake:
    api: http://127.0.0.1:5734/v1
`;

function fixture(t) {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), "novogent-homes-")));
  const root = join(temp, "repo");
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const variable = process.platform === "win32" ? "LOCALAPPDATA" : "XDG_DATA_HOME";
  const old = process.env[variable];
  process.env[variable] = join(temp, "data");
  t.after(() => {
    if (old === undefined) delete process.env[variable];
    else process.env[variable] = old;
  });
  const primary = developmentPaths(root);
  const second = developmentPaths(root, "second");
  mkdirSync(join(root, "hermes-plugin"), { recursive: true });
  for (const paths of [primary, second]) {
    const { home, locks, outside, workspace } = paths;
    mkdirSync(locks, { recursive: true });
    mkdirSync(outside, { recursive: true });
    symlinkSync(outside, workspace, "junction");
    for (const dir of [home, join(home, "profiles/ada"), join(home, "profiles/bora")]) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "config.yaml"), config);
    }
    const link = join(home, "plugins/novogent");
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(join(root, "hermes-plugin"), link, "junction");
  }
  return { primary, second, check: () => inspectDevelopmentHome(root, "second") };
}

test("two development roots use distinct local paths and only the fake provider", (t) => {
  const { primary, second, check } = fixture(t);
  const checked = check();
  assert.equal(checked.port, 5734);
  assert.notEqual(checked.outside, primary.outside);
  writeFileSync(
    join(second.home, "profiles/ada/config.yaml"),
    config.replace("127.0.0.1", "example.invalid"),
  );
  assert.throws(check, /local fake model/);
});

test("each smoke workspace has a home of its own, and an unknown name has none", () => {
  const homes = ["primary", "smoke-1", "smoke-2"].map(
    (name) => developmentPaths("/repo", name).home,
  );
  assert.equal(new Set(homes).size, 3);
  assert.equal(homes[1], developmentPaths("/repo", "primary", "smoke-1").home);
  assert.throws(() => developmentPaths("/repo", "../production"), /Unknown development home/);
});

test("a companion cannot enable a profile plugin outside the development checkout", (t) => {
  const { second, check } = fixture(t);
  const plugins = join(second.home, "profiles/ada/plugins");
  mkdirSync(plugins);
  const link = join(plugins, "novogent");
  symlinkSync(second.outside, link, "junction");
  assert.throws(check, /Untrusted development profile plugin/);
  rmSync(link);
  symlinkSync(join(second.home, "plugins/novogent"), link, "junction");
  assert.equal(check().port, 5734);
});

test("missing and aliased paths are refused before setup can start Hermes", (t) => {
  const { primary, second, check } = fixture(t);
  for (const key of ["workspace", "locks", "home"]) {
    rmSync(second[key], { recursive: true });
    assert.throws(check);
    symlinkSync(key === "workspace" ? primary.outside : primary[key], second[key], "junction");
    assert.throws(check, /aliased|workspace/);
    rmSync(second[key], { recursive: true });
    if (key === "workspace") symlinkSync(second.outside, second.workspace, "junction");
    if (key === "locks") mkdirSync(second.locks);
  }
});
