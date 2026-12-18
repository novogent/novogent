import assert from "node:assert/strict";
import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { test } from "node:test";

import { keepAwakeCommand, wakefulness } from "./keep-awake.ts";

test("each operating system holds the computer awake with its own tool, tied to the server", () => {
  assert.deepEqual(keepAwakeCommand("darwin", 4242), {
    command: "caffeinate",
    args: ["-i", "-w", "4242"],
  });
  const linux = keepAwakeCommand("linux", 4242);
  assert.equal(linux?.command, "systemd-inhibit");
  assert.ok(linux?.args.includes("--what=idle:sleep"));
  assert.deepEqual(linux?.args.slice(-2), ["sleep", "infinity"]);
  const windows = keepAwakeCommand("win32", 4242);
  assert.equal(windows?.command, "powershell.exe");
  const script = windows?.args.at(-1) ?? "";
  assert.match(script, /SetThreadExecutionState\(2147483649\)/);
  assert.match(script, /Get-Process -Id 4242/);
  assert.equal(keepAwakeCommand("aix", 4242), null);
});

test("the hold starts the tool once, ends it on release, and a tool that ends alone is not restarted", () => {
  const started: (EventEmitter & { killed: boolean })[] = [];
  const spawn = () => {
    const child = Object.assign(new EventEmitter(), {
      killed: false,
      kill() {
        child.killed = true;
        return true;
      },
    });
    started.push(child);
    return child as unknown as ChildProcess;
  };
  const lines: string[] = [];
  const hold = wakefulness({ platform: "darwin", spawn, log: (line) => lines.push(line) });

  hold.set(true);
  hold.set(true);
  assert.equal(started.length, 1);
  assert.equal(hold.holding(), true);
  hold.set(false);
  assert.equal(started[0]?.killed, true);
  assert.equal(hold.holding(), false);

  hold.set(true);
  assert.equal(started.length, 2);
  started[1]?.emit("exit", 1, null);
  assert.equal(hold.holding(), false);
  assert.match(lines.join("\n"), /caffeinate ended \(exit 1\)/);
  hold.set(true);
  assert.equal(started.length, 2, "the same wish does not start the tool again");
});
