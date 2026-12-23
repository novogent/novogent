import assert from "node:assert/strict";
import { test } from "node:test";

import { PressGate } from "../preload/gate.ts";
import { CaptureGrants, capturesOf } from "./capture.ts";
import { NewWindows } from "./new-windows.ts";
import type { Capture } from "./state.ts";

const event = (type: string, timeStamp: number, over = {}) => ({
  type,
  timeStamp,
  isTrusted: true,
  ...over,
});

test("a page's call beyond its window runs once for a press, and never for a made-up one", () => {
  let told = 0;
  const gate = new PressGate(new EventTarget(), () => (told += 1));
  const act = () => "done";
  assert.equal(gate.once(act, "refused", 0), "refused", "nothing was pressed");
  gate.hear(event("click", 10, { isTrusted: false }));
  gate.hear(event("keydown", 10, { repeat: true }));
  assert.equal(gate.once(act, "refused", 20), "refused");

  gate.hear(event("pointerup", 100));
  assert.equal(gate.once(act, "refused", 110), "done");
  gate.hear(event("click", 120));
  assert.equal(gate.once(act, "refused", 130), "refused", "a release and its click are one press");

  gate.hear(event("click", 5_000));
  assert.equal(gate.once(act, "refused", 5_010), "done", "a screen reader sends a click alone");
  gate.hear(event("keydown", 10_000));
  assert.equal(gate.once(act, "refused", 60_000), "refused", "a press long past");
  assert.equal(gate.forWindow(act, 20_000), null, "a window comes just after its press");
  assert.equal(told, 3, "the shell hears each press once, and none that was made up");

  let moved = 0;
  gate.while(() => (moved += 1), 60_000);
  gate.hear(event("pointerup", 70_000));
  gate.while(() => (moved += 1), 70_010);
  gate.while(() => (moved += 1), 70_020);
  assert.equal(moved, 2, "a list is sorted step by step");
});

test("a window opens for whoever announced it, once, and never in another document's place", () => {
  const windows = new NewWindows();
  const page = {};
  const link = "https://example.com/pressed";
  const theirs = "https://example.com/theirs";
  assert.equal(windows.take(page, "", theirs, 0), null, "a script nobody pressed for");

  // A frame's script that opens again and again does not get the window of the page's link.
  windows.announce(page, "page", link, 0);
  assert.equal(windows.take(page, "", theirs, 1), null);
  assert.equal(windows.take({}, "", link, 1), null, "another company's window");
  assert.equal(windows.take(page, "", link, 1), "page");
  assert.equal(windows.take(page, "", link, 2), null, "spent");

  const own = windows.announce(page, "page", null, 0);
  const framed = windows.announce(page, "frame", null, 0);
  assert.equal(windows.take(page, framed, theirs, 1), "frame");
  assert.equal(windows.take(page, own, "about:blank", 1), "page", "neither takes the other's");
  assert.equal(windows.take(page, windows.announce(page, "page", null, 0), link, 60_000), null);
});

test("a company records only after the person's yes, asked by a press in a window in view", async () => {
  const allowed = new Map<string, Capture[]>();
  const asked: string[] = [];
  let state = { here: false, inView: true, pressed: true, yes: false };
  const chat = {};
  const grants = new CaptureGrants<object>({
    onThisComputer: () => state.here,
    inView: () => state.inView,
    allowed: (id) => allowed.get(id) ?? [],
    pressed: () => state.pressed,
    ask: async (id, devices) => {
      asked.push(`${id}: ${devices.join(", ")}`);
      return state.yes;
    },
    allow: (id, devices) => void allowed.set(id, [...(allowed.get(id) ?? []), ...devices]),
  });
  const microphone = capturesOf(["audio"]);
  assert.deepEqual(capturesOf(undefined), []);
  assert.equal(await grants.request("acme", [], chat), false, "some other capture");
  assert.equal(await grants.request("acme", microphone, chat), false, "the person said no");

  state = { ...state, yes: true, pressed: false };
  assert.equal(await grants.request("acme", microphone, chat), false, "no press, no question");
  state = { ...state, pressed: true, inView: false };
  assert.equal(await grants.request("acme", microphone, chat), false, "a hidden window");
  assert.deepEqual(asked, ["acme: microphone"]);

  state = { ...state, inView: true };
  const both = [grants.request("acme", microphone, chat), grants.request("acme", microphone, chat)];
  assert.deepEqual(await Promise.all(both), [true, true]);
  assert.equal(asked.length, 2, "two requests at once ask once");
  state = { ...state, pressed: false };
  assert.equal(await grants.request("acme", microphone, chat), true, "a yes is kept");
  assert.equal(grants.granted("acme", ["camera"]), false, "for that device");
  assert.equal(grants.granted("north", microphone), false, "and that company");
  state = { ...state, here: true };
  assert.equal(
    await grants.request("north", ["camera"], chat),
    true,
    "this computer's own Novogent",
  );
  assert.equal(asked.length, 2);
});
