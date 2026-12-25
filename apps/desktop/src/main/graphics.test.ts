import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { Graphics, PageCrashes, SLOW_DRAWING_ARGUMENT, type GraphicsHost } from "./graphics.ts";

const HOUR = 60 * 60_000;
const CRASH = { type: "GPU", reason: "crashed", exitCode: 1 };

/** One computer whose app starts several times; `start` is one start of it. */
function computer(t: TestContext, platform: NodeJS.Platform = "win32") {
  const root = mkdtempSync(join(tmpdir(), "novogent-graphics-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const place = { folder: join(root, "data"), now: 1_000 * HOUR };
  const mark = () => existsSync(join(place.folder, "slow-drawing"));
  const start = (args: string[] = ["."]) => {
    const seen = { slowly: 0, restarts: [] as string[][], calm: [] as (() => void)[], stopped: 0 };
    const host: GraphicsHost = {
      platform,
      folder: place.folder,
      args,
      now: () => place.now,
      warn: () => undefined,
      drawSlowly: () => void (seen.slowly += 1),
      restart: (next) => void seen.restarts.push(next),
      later: (_ms, act) => {
        seen.calm.push(act);
        return () => void (seen.stopped += 1);
      },
    };
    return { graphics: new Graphics(host), seen };
  };
  return { root, place, mark, start };
}

test("a crash before the first window restarts the app once with the slower drawing", (t) => {
  const { mark, start } = computer(t);
  const first = start([".", "novogent://bots/x"]);
  assert.equal(first.graphics.slow, false);
  first.graphics.processGone(CRASH);
  first.graphics.processGone(CRASH);
  const [args = []] = first.seen.restarts;
  assert.deepEqual(first.seen.restarts, [[".", "novogent://bots/x", SLOW_DRAWING_ARGUMENT]]);
  assert.ok(mark());

  const second = start(args);
  assert.ok(second.graphics.slow);
  assert.equal(second.seen.slowly, 1);
  second.graphics.processGone(CRASH);
  assert.deepEqual(second.seen.restarts, []);
});

test("a later crash only leaves the mark, which goes after ten calm minutes", (t) => {
  const { mark, start } = computer(t);
  const { graphics, seen } = start();
  graphics.windowDrawn();
  graphics.processGone(CRASH);
  graphics.processGone(CRASH);
  assert.deepEqual(seen.restarts, []);
  // The second crash starts the ten minutes over.
  assert.equal(seen.stopped, 1);
  assert.ok(mark());
  assert.ok(start().graphics.slow);
  seen.calm.at(-1)?.();
  assert.equal(mark(), false);
  assert.equal(start().graphics.slow, false);
});

test("a mark older than a day, or one that does not read, no longer counts", (t) => {
  const { place, mark, start } = computer(t);
  start().graphics.processGone(CRASH);
  place.now += 23 * HOUR;
  assert.ok(start().graphics.slow);
  place.now += 2 * HOUR;
  assert.equal(start().graphics.slow, false);
  assert.equal(mark(), false);
  writeFileSync(join(place.folder, "slow-drawing"), "no date");
  assert.equal(start().graphics.slow, false);
});

test("where the mark cannot be written the argument still ends the restarts", (t) => {
  const { root, place, mark, start } = computer(t);
  // A file where the data folder should be.
  place.folder = join(root, "file");
  writeFileSync(place.folder, "");
  const first = start();
  first.graphics.processGone(CRASH);
  assert.equal(mark(), false);
  const second = start(first.seen.restarts[0]);
  assert.ok(second.graphics.slow);
  second.graphics.processGone(CRASH);
  assert.deepEqual(second.seen.restarts, []);
});

test("a clean exit, another process and a Mac change nothing", (t) => {
  const { mark, start } = computer(t);
  const { graphics, seen } = start();
  graphics.processGone({ ...CRASH, reason: "clean-exit" });
  graphics.processGone({ ...CRASH, type: "Utility" });
  assert.deepEqual([seen.restarts, mark()], [[], false]);

  const mac = computer(t, "darwin");
  const onMac = mac.start([".", SLOW_DRAWING_ARGUMENT]);
  onMac.graphics.processGone(CRASH);
  assert.deepEqual([onMac.graphics.slow, onMac.seen.restarts, mac.mark()], [false, [], false]);
});

test("the person's try restarts without the mark and the argument", (t) => {
  const { mark, start } = computer(t);
  start().graphics.processGone(CRASH);
  const { graphics, seen } = start([".", SLOW_DRAWING_ARGUMENT]);
  graphics.drawNormally();
  assert.deepEqual([seen.restarts, mark()], [[["."]], false]);
});

test("a crashed page loads again once a minute, then says so, after a try again too", () => {
  const crashes = new PageCrashes();
  assert.deepEqual(
    [0, 10_000, 20_000, 90_000].map((at) => crashes.next(at, false)),
    ["reload", "page", "page", "reload"],
  );
});

test("the page that says so does not load for ever when it crashes too", () => {
  const crashes = new PageCrashes();
  crashes.next(0, false);
  crashes.next(10_000, false);
  assert.equal(crashes.next(11_000, true), "leave");
});
