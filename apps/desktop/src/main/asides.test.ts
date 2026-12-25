import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";

import type { BrowserWindow } from "electron";

import { Asides, type Aside } from "./asides.ts";
import type { LockAfter } from "../shared/channels.ts";
import { AppLock } from "./lock.ts";

/** A window as far as these windows use one. */
class FakeWindow extends EventEmitter {
  audible = false;
  readonly webContents = { isCurrentlyAudible: () => this.audible };
  visible = false;
  focused = false;
  gone = false;
  top = false;
  isDestroyed = () => this.gone;
  isVisible = () => this.visible;
  isFocused = () => this.focused;
  setAlwaysOnTop = (on: boolean) => void (this.top = on);
  hide = () => void (this.visible = this.focused = false);
  destroy = () => {
    this.gone = true;
    this.emit("closed");
  };
  close() {
    let kept = false;
    this.emit("close", { preventDefault: () => (kept = true) });
    if (!kept) this.destroy();
  }
}

function windows() {
  const made: FakeWindow[] = [];
  const paths = new Map<Aside, string>();
  const state = { quitting: false };
  const fake = (aside: Aside) => aside.window as unknown as FakeWindow;
  const asides = new Asides({
    create: () => {
      const window = new FakeWindow();
      made.push(window);
      return window as unknown as BrowserWindow;
    },
    pathOf: (aside) => paths.get(aside) ?? null,
    go: (aside, path) => void paths.set(aside, path),
    load: (aside, path) => void paths.set(aside, path),
    show: (aside) => {
      for (const each of made) each.focused = false;
      fake(aside).visible = fake(aside).focused = true;
      fake(aside).emit("show");
    },
    quitting: () => state.quitting,
  });
  return { asides, made, paths, state };
}

test("quick chat has one window, which its key puts away with what the person left in it", () => {
  const { asides, made, paths, state } = windows();
  asides.quick("acme", "/bots/ada");
  const [quick] = asides.list();
  assert.ok(quick && made[0]);
  assert.equal(made[0].top, true);
  assert.equal(asides.inFront("acme", "/bots/ada"), true);
  asides.quick("acme", "/bots/ada");
  assert.equal(made[0].visible, false);
  paths.set(quick, "/bots/ada?topic=1");
  asides.quick("acme", "/bots/ada");
  assert.equal(paths.get(quick), "/bots/ada?topic=1", "the topic it was left on stays");
  made[0].close();
  assert.equal(made[0].gone, false, "its close button puts it away");
  asides.rest(1000, Date.now() + 500);
  assert.equal(made[0].gone, false);
  asides.rest(1000, Date.now() + 2000);
  assert.equal(made[0].gone, false, "a page that holds something, or has not said, stays");
  quick.busy = false;
  made[0].audible = true;
  asides.rest(1000, Date.now() + 2000);
  assert.equal(made[0].gone, false, "a call goes on");
  made[0].audible = false;
  asides.rest(1000, Date.now() + 2000);
  assert.equal(made[0].gone, true, "a page nobody looks at is freed");
  asides.quick("acme", "/bots/ada");
  asides.quick("beta", "/bots/bora");
  assert.equal(made.length, 3);
  assert.deepEqual(
    asides.list().map(({ company, window }) => [company, window.isVisible()]),
    [
      ["acme", false],
      ["beta", true],
    ],
    "another company's quick chat only steps aside",
  );
  state.quitting = true;
  made[2]?.close();
  assert.equal(made[2]?.gone, true, "quitting is not held up");
});

test("a picture for quick chat brings its window forward and never puts it away", () => {
  const { asides, made, paths } = windows();
  const quick = asides.bringQuick("acme", "/bots/ada");
  paths.set(quick, "/bots/bora");
  assert.equal(asides.bringQuick("acme", "/bots/ada"), quick);
  assert.equal(made[0]?.visible, true);
  assert.equal(paths.get(quick), "/bots/bora", "the chat that is open takes it");
  made[0]?.hide();
  asides.bringQuick("acme", "/bots/ada");
  assert.deepEqual([made.length, made[0]?.visible], [1, true]);
});

test("a chat opens once in a window of its own and leaves with its company", () => {
  const { asides, made } = windows();
  asides.openChat("acme", "/bots/ada");
  asides.openChat("acme", "/bots/bora");
  asides.openChat("acme", "/bots/ada");
  assert.equal(made.length, 2);
  assert.equal(asides.inFront("acme", "/bots/bora"), false);
  assert.equal(asides.inFront("beta", "/bots/ada"), false, "another company's chat");
  const [ada] = asides.list();
  assert.ok(ada);
  asides.setOnTop(ada, true);
  assert.equal(made[0]?.top, true);
  asides.closeOf("acme");
  assert.deepEqual(asides.list(), []);
});

test("a locked app opens nothing until the system knows the person, and then the last thing asked for", async () => {
  const done: string[] = [];
  let after: LockAfter | null = null;
  let known = false;
  const lock = new AppLock({
    after: () => after,
    verify: async () => {
      done.push("asked");
      if (!known) throw new Error("cancelled");
      return true;
    },
    hide: () => done.push("hidden"),
    restore: () => done.push("back"),
  });
  lock.lock();
  assert.equal(lock.locked, false, "off by default");
  after = 0;
  lock.tick(1_000_000);
  assert.equal(lock.locked, false, "with the screen only");
  after = 5;
  lock.tick(299);
  assert.equal(lock.locked, false);
  lock.tick(300);
  assert.equal(lock.locked, true);
  lock.pass(() => done.push("tray"));
  assert.equal(await lock.unlock(), false);
  assert.deepEqual(done, ["hidden", "asked"]);
  known = true;
  lock.pass(() => done.push("tray"));
  lock.pass(() => done.push("note"));
  await lock.unlock();
  assert.deepEqual(done, ["hidden", "asked", "asked", "back", "note"]);
  lock.pass(() => done.push("now"));
  assert.equal(done.at(-1), "now");
});
