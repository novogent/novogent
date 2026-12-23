import assert from "node:assert/strict";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { Consents } from "./consent.ts";
import { homeDigest, runsHere } from "./homes.ts";
import { findShell } from "./shell.ts";

const SERVER = "https://one.example";
function place(t: TestContext) {
  const folder = mkdtempSync(join(tmpdir(), "novogent-consent-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "data", "device.json");
  const warned: string[] = [];
  const open = (machine = "machine-1") =>
    new Consents(file, machine, (line) => void warned.push(line));
  return { file, folder, open, warned };
}

test("an answer holds for its address, account, Bot and computer alone, and over a restart", (t) => {
  const { file, open } = place(t);
  const consents = open();
  const asked = { server: SERVER, account: "u1", bot: "ada", computer: consents.computer(SERVER) };
  assert.equal(consents.answer(asked), null);
  consents.set(asked, true);
  consents.set({ ...asked, bot: "bora" }, false);
  assert.equal(statSync(file).mode & 0o777, 0o600);

  const later = open();
  assert.equal(later.computer(SERVER), asked.computer);
  assert.equal(later.answer(asked), true);
  assert.equal(later.answer({ ...asked, bot: "bora" }), false);
  const elsewhere = "https://two.example";
  for (const other of [
    { server: elsewhere, computer: later.computer(elsewhere) },
    { server: elsewhere },
    { account: "u2" },
    { bot: "cem" },
    { computer: "0".repeat(32) },
  ])
    assert.equal(later.answer({ ...asked, ...other }), null, JSON.stringify(other));
  later.set({ ...asked, computer: "0".repeat(32) }, false);
  assert.equal(later.answer(asked), true);

  // It names what an answer belongs to, and nothing else.
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(file, "utf8"))), ["machine", "workspaces"]);
  assert.doesNotMatch(readFileSync(file, "utf8"), /machine-1/);
});

test("a rule against people's computers drops every yes, and a removed workspace everything", (t) => {
  const { open } = place(t);
  const consents = open();
  const asked = { server: SERVER, account: "u1", bot: "ada", computer: consents.computer(SERVER) };
  consents.set(asked, true);
  consents.set({ ...asked, account: "u2" }, true);
  consents.set({ ...asked, bot: "bora" }, false);
  consents.withdraw(SERVER);
  for (const read of [consents, open()]) {
    assert.equal(read.answer(asked), null);
    assert.equal(read.answer({ ...asked, account: "u2" }), null);
    assert.equal(read.answer({ ...asked, bot: "bora" }), false);
  }
  consents.forget(SERVER);
  assert.notEqual(open().computer(SERVER), asked.computer);
});

test("a file of another computer, one open to others and a broken one count for nothing", (t) => {
  const { file, open } = place(t);
  const consents = open();
  const asked = { server: SERVER, account: "u1", bot: "ada", computer: consents.computer(SERVER) };
  consents.set(asked, true);
  assert.equal(open("machine-2").answer(asked), null);
  assert.equal(open().answer(asked), true);
  chmodSync(file, 0o644);
  assert.equal(open().answer(asked), null);
  chmodSync(file, 0o600);
  writeFileSync(file, "{");
  assert.equal(open().answer(asked), null);
});

test("a yes taken back does not return when the file could not be written", (t) => {
  const { file, open, warned } = place(t);
  const consents = open();
  const asked = { server: SERVER, account: "u1", bot: "ada", computer: consents.computer(SERVER) };
  consents.set(asked, true);
  // Nothing can be written over a folder.
  mkdirSync(join(`${file}.tmp`, "in-the-way"), { recursive: true });
  consents.set(asked, false);
  assert.equal(consents.answer(asked), false);
  assert.equal(open().answer(asked), null);
  assert.equal(warned.length > 0, true);
  assert.doesNotMatch(warned.join(), /one\.example|ada|device\.json/);
});

test("a Bot whose Hermes is on this computer is told by the installation, not the address", (t) => {
  const { folder } = place(t);
  const identity = "0123456789abcdef".repeat(2);
  const home = join(folder, "hermes");
  mkdirSync(home);
  const homes = [join(folder, "missing"), home];
  const computer = "c".repeat(32);
  assert.equal(runsHere(homeDigest(computer, identity), computer, homes), false);
  writeFileSync(join(home, "install_id"), `${identity}\n`);
  assert.equal(runsHere(homeDigest(computer, identity), computer, homes), true);
  assert.equal(runsHere(homeDigest("d".repeat(32), identity), computer, homes), false);
  assert.equal(runsHere(identity, computer, homes), false);
});

test("the shell is Bash, and on Windows only the one of Git", () => {
  const having =
    (...files: string[]) =>
    (path: string) =>
      files.includes(path);
  assert.equal(findShell({}, "linux", having("/usr/bin/bash", "/bin/sh")), "/usr/bin/bash");
  assert.equal(findShell({}, "darwin", having("/bin/sh")), null);
  const git = "C:\\Program Files\\Git\\bin\\bash.exe";
  const linux = "C:\\Windows\\System32\\bash.exe";
  const env = { Path: "C:\\Windows\\System32;D:\\Tools\\Git\\cmd;Git\\cmd" };
  assert.equal(findShell(env, "win32", having(linux, git)), git);
  assert.equal(findShell(env, "win32", having(linux)), null);
  const other = "D:\\Tools\\Git\\bin\\bash.exe";
  assert.equal(findShell(env, "win32", having("D:\\Tools\\Git\\cmd\\git.exe", other)), other);
});
