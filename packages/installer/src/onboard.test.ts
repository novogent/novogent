import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { GATEWAY_CLIENT_PATH, HERMES_TESTED_INSTALL } from "@novogent/hermes/install";

import { holdRunning } from "./backup/running.ts";
import { pairCompanion } from "./companion.ts";
import { companionLayout } from "./companion-config.ts";
import { layoutOf } from "./layout.ts";
import { chooseHome, settleHermes } from "./onboard.ts";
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

test("a new Hermes installed instead of the old one named is used, and installed once", async (t) => {
  const { bin } = machine(t, { runs: true });
  const person = process.env.HOME ?? "";
  const old = join(person, "old-hermes");
  writeFileSync(old, '#!/bin/sh\necho "Hermes Agent v0.9.0 (2026.1.1) · stable"\n');
  chmodSync(old, 0o755);
  const pinned = { ...HERMES_TESTED_INSTALL.sha256 };
  t.after(() => void Object.assign(HERMES_TESTED_INSTALL.sha256, pinned));
  const hash = createHash("sha256").update("the installer").digest("hex");
  Object.assign(HERMES_TESTED_INSTALL.sha256, { "install.sh": hash, "install.ps1": hash });
  t.mock.method(globalThis, "fetch", () => Promise.resolve(new Response("the installer")));

  const { ui } = await unattendedUi();
  ui.select = async (_message, choices) => {
    const choice = choices.find(({ value }) => value === "install");
    if (!choice) throw new Error("no way to install a new Hermes");
    return choice.value;
  };
  const launcher = join(person, ".local", "bin", "hermes");
  let installs = 0;
  ui.attach = () => {
    installs += 1;
    mkdirSync(join(launcher, ".."), { recursive: true });
    symlinkSync(bin, launcher);
    return Promise.resolve(0);
  };
  const hermes = await settleHermes(ui, { hermesBin: old, skipBrowser: true });
  assert.equal(hermes.bin, launcher);
  assert.equal(installs, 1);
});

/** A person who picks "It is in another folder" and types `folders` until one is accepted. */
function inAnotherFolder(ui: Ui, folders: string[]) {
  const refused: string[] = [];
  ui.select = async (_message, choices) => {
    const choice = choices.find(({ value }) => value === "folder");
    if (!choice) throw new Error("no way to name a folder");
    return choice.value;
  };
  ui.text = async (_message, options) => {
    for (const folder of folders) {
      const problem = options?.validate?.(folder);
      if (problem === undefined) return folder;
      refused.push(problem);
    }
    throw new Error("every folder was refused");
  };
  return refused;
}

test("a Hermes in a folder nothing leads to is used once the person names it", async (t) => {
  const { home, bin } = machine(t, { runs: true });
  const { ui, attached } = await unattendedUi();
  const refused = inAnotherFolder(ui, [tmpdir(), home]);
  const hermes = await settleHermes(ui, { skipBrowser: true });
  assert.deepEqual(refused, [ui.t("hermes.folderEmpty")]);
  assert.equal(hermes.bin, bin);
  assert.equal(hermes.source, "folder");
  assert.deepEqual(attached, [], "nothing was installed or updated");

  const layout = layoutOf(join(home, "..", "novogent"));
  const choice = await chooseHome(ui, { hermes: "existing" }, layout, hermes, undefined);
  assert.equal(choice.mode, "existing");
  assert.equal(choice.home, home);
  const again = await chooseHome(
    ui,
    { hermes: "existing" },
    layout,
    { ...hermes, source: "saved" },
    choice,
  );
  assert.equal(again.home, home, "running it again stays in that folder");
});

test("the company moves into the home the person names, never into another Novogent's", async (t) => {
  const { home, bin } = machine(t, { runs: true });
  const { ui } = await unattendedUi();
  const hermes = await settleHermes(ui, { hermesBin: bin, skipBrowser: true });
  const taken = join(home, "..", "other", "hermes");
  mkdirSync(join(taken, "sessions"), { recursive: true });
  writeFileSync(join(taken, "config.yaml"), "");
  writeFileSync(join(taken, "..", "install.json"), "{}");
  const refused = inAnotherFolder(ui, [taken, home]);
  const layout = layoutOf(join(home, "..", "novogent"));
  const choice = await chooseHome(ui, {}, layout, hermes, undefined);
  assert.deepEqual(refused, [ui.t("hermes.folderTaken")]);
  assert.deepEqual(choice, {
    mode: "existing",
    bin,
    agentDir: join(home, "hermes-agent"),
    home,
    lockDir: null,
    version: "1.1.0",
  });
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
