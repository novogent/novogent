import assert from "node:assert/strict";
import { test } from "node:test";

import type { AvailableComputer, ComputerSetup } from "@novogent/api/schemas/computer";
import { LIVE_CLOSE } from "@novogent/api/schemas/computer";

import { keysymOfKey, typedBetween } from "./keys.ts";
import { liveAfterClose, reconnectDelay, retryAfter } from "./live.ts";
import { computerChip, computerTileNote, computerView } from "./state.ts";

const base: AvailableComputer = {
  availability: "available",
  supported: true,
  installed: true,
  running: false,
  control: "bot",
  since: null,
  reason: "",
  blocker: null,
  size: { width: 1440, height: 900 },
  missing: [],
  placement: "gateway",
  memoryAvailableMb: 4096,
  canSetUp: false,
  setup: null,
  ask: null,
};
const setup = (
  phase: ComputerSetup["phase"],
  extra: Partial<ComputerSetup> = {},
): ComputerSetup => ({
  phase,
  line: null,
  command: null,
  needsRoot: false,
  ...extra,
});

test("a Hermes without computers, and a server that cannot have one, say so", () => {
  assert.deepEqual(computerView({ availability: "unavailable" }), { kind: "unavailable" });
  assert.deepEqual(computerView({ ...base, supported: false }), { kind: "unsupported" });
  assert.deepEqual(computerTileNote({ availability: "unavailable" }), {
    key: "computer.tile.unavailable",
    live: false,
  });
});

test("a computer that is not set up offers the setup only to who may run it", () => {
  assert.deepEqual(computerView({ ...base, installed: false }), {
    kind: "needs-setup",
    canSetUp: false,
  });
  assert.deepEqual(computerView({ ...base, installed: false, canSetUp: true }), {
    kind: "needs-setup",
    canSetUp: true,
  });
});

test("a running setup wins over everything else, and a failure keeps what to do", () => {
  const running = {
    ...base,
    installed: false,
    setup: setup("password", { line: "Reading lists" }),
  };
  assert.deepEqual(computerView(running), {
    kind: "setting-up",
    asking: true,
    line: "Reading lists",
  });
  assert.equal(computerTileNote(running).key, "computer.tile.settingUp");
  assert.deepEqual(computerChip(running), { key: "computer.chip.settingUp", yours: false });
  const failed = {
    ...base,
    installed: false,
    canSetUp: true,
    setup: setup("failed", { command: "apt-get install -y x", needsRoot: true }),
  };
  assert.deepEqual(computerView(failed), {
    kind: "setup-failed",
    canSetUp: true,
    command: "apt-get install -y x",
    needsRoot: true,
    line: null,
  });
});

test("after a setup the computer is off and says it is ready", () => {
  assert.deepEqual(computerView({ ...base, setup: setup("done") }), {
    kind: "off",
    blocked: false,
    justSetUp: true,
  });
  assert.deepEqual(computerView({ ...base, blocker: "not enough memory" }), {
    kind: "off",
    blocked: true,
    justSetUp: false,
  });
  assert.equal(computerChip(base), null, "a chat shows nothing while the computer is off");
});

test("the tile and the chip tell the Bot's use from yours and someone else's", () => {
  const on = (control: AvailableComputer["control"]) => ({ ...base, running: true, control });
  assert.deepEqual(computerTileNote(on("bot")), { key: "computer.tile.on", live: true });
  assert.deepEqual(computerTileNote(on("you")), { key: "computer.tile.yours", live: true });
  assert.deepEqual(computerTileNote(on("you-elsewhere")), {
    key: "computer.tile.yours",
    live: true,
  });
  assert.deepEqual(computerTileNote(on("someone")), { key: "computer.tile.inUse", live: true });
  assert.deepEqual(computerChip(on("you")), { key: "computer.chip.yours", yours: true });
  assert.deepEqual(computerChip(on("bot")), { key: "computer.chip.on", yours: false });
});

test("a dropped live view tries again with a growing pause; some closes stop it", () => {
  const dropped = liveAfterClose({ phase: "live" }, 1006);
  assert.deepEqual(dropped, { phase: "reconnecting", attempt: 0 });
  const again = liveAfterClose(dropped, LIVE_CLOSE.dropped);
  assert.deepEqual(again, { phase: "reconnecting", attempt: 1 });
  assert.equal(retryAfter(again), 1000);
  assert.equal(reconnectDelay(10), 8000);
  assert.deepEqual(liveAfterClose(again, LIVE_CLOSE.again), { phase: "connecting", attempt: 0 });
  assert.equal(retryAfter({ phase: "connecting", attempt: 0 }), 0);
  assert.deepEqual(liveAfterClose({ phase: "live" }, LIVE_CLOSE.off), { phase: "off" });
  assert.equal(retryAfter({ phase: "off" }), null);
  assert.deepEqual(liveAfterClose({ phase: "live" }, LIVE_CLOSE.signedOut), {
    phase: "ended",
    why: "signed-out",
  });
});

test("keys map to keysyms, and a phone keyboard's edits to presses", () => {
  assert.equal(keysymOfKey("a", "KeyA"), 0x61);
  assert.equal(keysymOfKey("ğ", "BracketLeft"), 0x100011f);
  assert.equal(keysymOfKey("Enter", "Enter"), 0xff0d);
  assert.equal(keysymOfKey("Shift", "ShiftRight"), 0xffe2);
  assert.equal(keysymOfKey("F5", "F5"), 0xffc2);
  assert.equal(keysymOfKey("Dead", "Quote"), null);
  assert.deepEqual(typedBetween("helo", "hello"), [0xff08, 0x6c, 0x6f]);
  assert.deepEqual(typedBetween("", "ab"), [0x61, 0x62]);
  assert.deepEqual(typedBetween("abc", "ab"), [0xff08]);
});
