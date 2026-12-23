import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

import { commandEnvironment } from "./environment.ts";
import { OUTPUT_BYTES, runCommand, scriptIn, Tail, type Command } from "./executor.ts";
import { readList, startedBy } from "./processes.ts";

/** Every command works in a new folder, which is its home as well, and leaves no process behind. */
function place(t: TestContext) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "novogent-device-")));
  const pids = new Set<number>();
  t.after(() => {
    for (const pid of pids) if (alive(pid)) process.kill(pid, "SIGKILL");
    rmSync(home, { recursive: true, force: true });
  });
  const env = commandEnvironment(
    { PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, HOME: home, TMPDIR: home },
    [],
  );
  const run = (script: string, over: Partial<Command> = {}) =>
    runCommand({
      shell: "/bin/bash",
      script,
      login: false,
      folder: null,
      stdin: null,
      timeoutMs: 20_000,
      env,
      home,
      ...over,
    });
  /** The process number a script wrote, once it is there. */
  const pid = async (name: string) => {
    for (let tries = 0; tries < 200; tries += 1) {
      try {
        const found = Number(readFileSync(join(home, name), "utf8"));
        if (found > 0) {
          pids.add(found);
          return found;
        }
      } catch {
        // Not written yet.
      }
      await wait(25);
    }
    throw new Error(`${name} was never written`);
  };
  return { env, home, pid, run };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
async function gone(pid: number): Promise<boolean> {
  for (let tries = 0; tries < 80 && alive(pid); tries += 1) await wait(25);
  return !alive(pid);
}

/** Runs on in the background, deaf to a polite end. */
const DEAF = `(trap '' TERM HUP INT; echo $BASHPID > deaf; while :; do sleep 0.2; done) &`;
// The Bash of macOS is older than BASHPID.
const DEAF_PID = DEAF.replace("$BASHPID", `$(sh -c 'echo $PPID')`);
/** Neither its parent nor, on macOS, its environment leads to this one: only the group does. */
const ORPHAN = "(/bin/sleep 60 & echo $! > orphan)";
/** Leaves the command's group and session, and its parent ends before it. */
const APART = `node -e '
  const { spawn } = require("node:child_process");
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { detached: true, stdio: "ignore" });
  require("node:fs").writeFileSync("apart", String(child.pid));
  child.unref();
'`;

test("a command's processes die with it: at its end, on timeout and on cancel", async (t) => {
  for (const [how, tail, code] of [
    ["end", "true", 0],
    ["timeout", "wait", 124],
    ["cancel", "wait", 130],
  ] as const) {
    await t.test(how, async (t) => {
      const { pid, run } = place(t);
      const command = run(
        `${ORPHAN}\n${DEAF_PID}\n${APART}\nwhile [ ! -s deaf ]; do sleep 0.05; done\n${tail}`,
        {
          timeoutMs: how === "timeout" ? 1_500 : 20_000,
        },
      );
      const left = [await pid("orphan"), await pid("deaf"), await pid("apart")];
      if (how === "cancel") command.cancel();
      const { exit_code } = await command.done;
      assert.equal(exit_code, code);
      for (const each of left) assert.ok(await gone(each), `${each} is still there`);
    });
  }
});

test("an app that quits kills its commands without another turn of its loop", async (t) => {
  const { env, home, pid } = place(t);
  const module = fileURLToPath(new URL("executor.ts", import.meta.url));
  const script = `
    const { runCommand, killAllNow } = await import(${JSON.stringify(module)});
    const { existsSync } = await import("node:fs");
    runCommand({ shell: "/bin/bash", script: ${JSON.stringify(`${ORPHAN}\n${DEAF_PID}\n${APART}\nwait`)}, login: false,
      folder: null, stdin: null, timeoutMs: 20000, env: ${JSON.stringify(env)}, home: ${JSON.stringify(home)} });
    while (!existsSync("deaf") || !existsSync("apart")) await new Promise((r) => setTimeout(r, 25));
    await new Promise((r) => setTimeout(r, 100));
    killAllNow();
    process.exit(0);`;
  const { status, stderr } = spawnSync(
    process.execPath,
    ["--import", import.meta.resolve("tsx"), "--input-type=module", "-e", script],
    { cwd: home, encoding: "utf8", timeout: 20_000, env: { ...env, PATH: env.PATH ?? "" } },
  );
  assert.equal(status, 0, stderr);
  for (const name of ["orphan", "deaf", "apart"]) assert.ok(await gone(await pid(name)), name);
});

test("a command's end spares the processes of one that still runs", async (t) => {
  const { pid, run } = place(t);
  // Hermes writes the exported variables of one command down and reads them into the next.
  const long = run(
    `export -p > state; ${DEAF_PID}
    while [ ! -s go ]; do sleep 0.05; done`,
  );
  await pid("deaf");
  const next = run(`. ./state; ${APART}; echo 1 > go2; sleep 1.5; echo done`);
  const apart = await pid("apart");
  await run("echo 1 > go").done;
  await long.done;
  assert.ok(alive(apart), "the later command's process carries the earlier one's marker as well");
  assert.equal((await next.done).output, "done\n");
  assert.ok(await gone(apart));
});

test("a command sees the short list and nothing else of the app's environment", async (t) => {
  const { home, run } = place(t);
  const env = commandEnvironment(
    {
      PATH: `/opt/novogent:/usr/bin:/bin:.:/opt/novogent/bin:${home}/bin`,
      HOME: home,
      USER: "person",
      LOGNAME: "person",
      LANG: "tr_TR.UTF-8",
      LC_CTYPE: "UTF-8",
      TMPDIR: home,
      DISPLAY: ":0",
      LC_TOKEN: "x",
      HERMES_HOME: "/hermes",
      NOVOGENT_HOME: "/novogent",
      BETTER_AUTH_SECRET: "x",
      ANTHROPIC_API_KEY: "x",
      PORT: "5731",
      SSH_AUTH_SOCK: "/agent",
      ELECTRON_RUN_AS_NODE: "1",
      NODE_OPTIONS: "--inspect",
      BASH_ENV: "/evil",
      DYLD_INSERT_LIBRARIES: "/evil",
      LD_PRELOAD: "/evil",
      npm_config_token: "x",
    },
    ["/opt/novogent"],
    "linux",
  );
  const { output } = await run("/usr/bin/env -0", { env }).done;
  const seen = Object.fromEntries(
    output
      .split("\0")
      .filter(Boolean)
      .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
  );
  const markers = Object.keys(seen).filter((name) => /^NOVOGENT_COMMAND_[0-9a-f]{32}$/.test(name));
  assert.equal(markers.length, 1);
  delete seen[markers[0] ?? ""];
  assert.deepEqual(seen, {
    PATH: `/usr/bin:/bin:${home}/bin`,
    HOME: home,
    USER: "person",
    LOGNAME: "person",
    LANG: "tr_TR.UTF-8",
    LC_CTYPE: "UTF-8",
    TMPDIR: home,
    DISPLAY: ":0",
    // Bash's own.
    PWD: home,
    SHLVL: seen.SHLVL,
    _: "/usr/bin/env",
  });
});

test("the environment on Windows, whose names come in any case", () => {
  assert.deepEqual(
    commandEnvironment(
      {
        Path: "C:\\Windows\\System32;C:\\App\\bin;tools",
        SYSTEMROOT: "C:\\Windows",
        UserProfile: "C:\\Users\\p",
        Temp: "C:\\T",
        HERMES_HOME: "C:\\h",
        HOME: "C:\\elsewhere",
      },
      ["C:\\App"],
      "win32",
    ),
    {
      PATH: "C:\\Windows\\System32",
      SystemRoot: "C:\\Windows",
      USERPROFILE: "C:\\Users\\p",
      TEMP: "C:\\T",
    },
  );
});

test("output is bounded while it streams, and need not be text", async (t) => {
  const { run } = place(t);
  const before = process.memoryUsage().rss;
  // The size is the test, not the speed: a loaded machine needs over 20 s for it.
  const long = await run("head -c 200000000 /dev/zero | tr '\\0' 'a'; echo end", {
    timeoutMs: 180_000,
  }).done;
  assert.ok(process.memoryUsage().rss - before < 150_000_000, "200 MB went by");
  assert.equal(long.output.length, OUTPUT_BYTES);
  assert.ok(long.truncated && long.output.endsWith("aaaend\n"));

  const odd = await run(`printf 'a\\377\\376\\0b'; printf '\\303' >&2; exit 3`).done;
  assert.equal(odd.exit_code, 3);
  assert.match(odd.output, /^a\ufffd\ufffd\0b/);
  assert.equal(odd.truncated, false);
});

test("the tail keeps the last bytes in any pieces, from a whole character on", () => {
  for (const size of [1, 3, 7, 50]) {
    const tail = new Tail(10);
    const all = Buffer.from("0123456789abcdef\u011f\u011f\u011f\u011f\u011f");
    for (let at = 0; at < all.length; at += size) tail.push(all.subarray(at, at + size));
    assert.equal(tail.text(), "\u011f".repeat(5));
    assert.ok(tail.truncated);
  }
  const cut = new Tail(4);
  cut.push(Buffer.from("x\u20ac\u20ac"));
  assert.equal(cut.text(), "\u20ac");
  const whole = new Tail(4);
  whole.push(Buffer.from("abcd"));
  assert.deepEqual([whole.text(), whole.truncated], ["abcd", false]);
});

test("a large input arrives whole, and one nobody reads breaks nothing", async (t) => {
  const { run } = place(t);
  const stdin = "\u011f".repeat(4 << 20);
  assert.equal((await run("wc -c | tr -d ' '", { stdin }).done).output, `${8 << 20}\n`);
  assert.equal((await run("exit 4", { stdin }).done).exit_code, 4);
});

test("a command starts in its folder or not at all, and one that cannot start says so", async (t) => {
  const { home, run } = place(t);
  assert.equal((await run("pwd").done).output, `${home}\n`);
  assert.equal((await run("pwd", { folder: "~" }).done).output, `${home}\n`);
  await run('mkdir "it\'s"').done;
  assert.equal((await run("pwd", { folder: "~/it's" }).done).output, `${home}/it's\n`);
  assert.equal((await run("echo ran", { folder: "/nowhere" }).done).exit_code, 126);
  assert.equal(scriptIn("/a b", "x"), "cd -- '/a b' || exit 126\nx");
  for (const over of [{ shell: join(home, "none") }, { script: "echo \0" }]) {
    const { exit_code, output } = await run("true", over).done;
    assert.equal(exit_code, 126);
    assert.doesNotMatch(output, /none|echo/);
  }
  assert.equal((await run(`: ${"x".repeat(3_000_000)}`).done).exit_code, 126);
});

test("what counts as started by a command", () => {
  const list = readList(
    " 10 1 bash\n 11 10 sleep\n 12 11 sleep\n 20 1 node A=1 M1=1\n 21 1 node M1=1 M2=1\n 30 1 other\nnoise",
    { wanted: ["M1="], others: () => ["M2="] },
  );
  assert.deepEqual(startedBy(10, true, list).sort(), [11, 12, 20]);
  assert.deepEqual(startedBy(10, false, list), [20], "10 is a stranger's number by now");
  const orphans = list.filter((each) => each.pid !== 10);
  assert.deepEqual(startedBy(10, false, orphans).sort(), [11, 12, 20], "Windows keeps the parent");
  assert.deepEqual(startedBy(1, true, [{ pid: process.pid, parent: 1, marked: true }]), []);
});
