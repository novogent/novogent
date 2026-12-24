import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { GATEWAY_CLIENT_PATH } from "@novogent/hermes/install";

import { holdRunning } from "./backup/running.ts";
import { pairCompanion } from "./companion.ts";
import { companionLayout } from "./companion-config.ts";
import { settleHermes } from "./onboard.ts";
import { createTranslate } from "./strings.ts";
import { Stop, type Ui } from "./ui.ts";

/** A Ui that takes every question's default, as `--yes` does, and records the programs it runs. */
async function unattendedUi() {
  const attached: string[][] = [];
  const say = () => {};
  const ui: Ui = {
    attended: false,
    t: await createTranslate("en", "terminal"),
    intro: say,
    outro: say,
    step: say,
    info: say,
    ok: say,
    warn: say,
    fail: say,
    note: say,
    address: say,
    select: async (_message, choices, initial) => {
      const value = initial ?? choices[0]?.value;
      if (value === undefined) throw new Error("a question without choices");
      return value;
    },
    confirm: (_message, initial) => Promise.resolve(initial),
    text: () => Promise.reject(new Error("no question expected")),
    secret: () => Promise.reject(new Error("no question expected")),
    task: (_text, work) => work(),
    attach: (command, args) => {
      attached.push([command, ...args]);
      return Promise.resolve(0);
    },
  };
  return { ui, attached };
}

/**
 * A machine with no Hermes of its own and one Hermes installed for `<root>/company`, which answers
 * only under that home, as a launcher whose tools live in its home does.
 */
function machine(t: TestContext, { runs }: { runs: boolean }) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "novogent-settle-")));
  const saved = {
    HOME: process.env.HOME,
    PATH: process.env.PATH,
    HERMES_HOME: process.env.HERMES_HOME,
  };
  t.after(() => {
    for (const [key, value] of Object.entries(saved))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    rmSync(root, { recursive: true, force: true });
  });
  process.env.HOME = join(root, "person");
  process.env.PATH = "/usr/bin:/bin";
  delete process.env.HERMES_HOME;
  mkdirSync(process.env.HOME, { recursive: true });

  const home = join(root, "company");
  const agent = join(home, "hermes-agent");
  const bin = join(agent, ".hermes", "bin", "hermes");
  mkdirSync(join(bin, ".."), { recursive: true });
  mkdirSync(join(agent, GATEWAY_CLIENT_PATH, ".."), { recursive: true });
  writeFileSync(join(agent, GATEWAY_CLIENT_PATH), "");
  writeFileSync(join(home, "config.yaml"), "");
  const answer = runs
    ? `[ "$HERMES_HOME" = "${home}" ] || { echo "no dependency environment for this home" >&2; exit 1; }\necho "Hermes Agent v1.1.0 (2026.12.23) · stable"\necho "Install directory: ${agent}"`
    : `echo "the install is broken" >&2; exit 1`;
  writeFileSync(bin, `#!/bin/sh\n${answer}\n`);
  chmodSync(bin, 0o755);
  return { bin, home };
}

test("a named Hermes installed for another home is found under that home and used", async (t) => {
  const { bin, home } = machine(t, { runs: true });
  const { ui, attached } = await unattendedUi();
  const hermes = await settleHermes(ui, { hermesBin: bin, skipBrowser: true });
  assert.equal(hermes.bin, bin);
  assert.equal(hermes.home, home);
  assert.equal(hermes.version, "1.1.0");
  assert.deepEqual(attached, []);
});

test("a named Hermes that does not run stops the install and changes no other Hermes", async (t) => {
  const { bin } = machine(t, { runs: false });
  const { ui, attached } = await unattendedUi();
  await assert.rejects(
    settleHermes(ui, { hermesBin: bin, skipBrowser: true }),
    (error: unknown) => {
      assert.ok(error instanceof Stop);
      assert.match(error.message, /does not run/);
      return true;
    },
  );
  assert.deepEqual(attached, [], "no update and no installer ran");
});

test("a competing pair stops before changing the home or requesting a code", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "novogent-pair-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const { layout } = companionLayout(home, "studio");
  mkdirSync(layout.home, { recursive: true });
  const release = holdRunning(join(layout.home, ".pairing"));
  const { ui, attached } = await unattendedUi();
  try {
    await assert.rejects(
      pairCompanion(ui, { home, source: home, origin: "https://team.example", address: "studio" }),
      (error: unknown) => error instanceof Stop && error.message === ui.t("companion.busy"),
    );
    assert.deepEqual(attached, []);
  } finally {
    release();
  }
});
