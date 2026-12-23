import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { Consents } from "./consent.ts";
import type { DeviceAnswer } from "./link.ts";
import { markDigest, Marks } from "./marks.ts";
import { Questions } from "./question.ts";
import { Runs } from "./runs.ts";
import { DeviceWorkspace } from "./workspace.ts";

const SERVER = "https://one.example";
const HOME = "a".repeat(64);
const MINUTE = 60_000;
const window = { name: "window" };
const ada = { botId: "ada", topic: null };

/** One workspace on this computer, with a server the test speaks for and a box it answers. */
async function computer(
  t: TestContext,
  { button = 1 as number | null, server = SERVER, development = false } = {},
) {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "novogent-workspace-")));
  const home = join(folder, "home");
  const state = {
    now: 1_000_000,
    account: "u1" as string | null,
    button,
    /** How long the person looks at a box, on the test's clock. */
    looks: 5_000,
    /** Whether the workspace takes what the app reports to it. */
    takes: true,
    boxes: [] as { bot: string; command: string; window: object }[],
    during: () => undefined as void | Promise<void>,
  };
  const now = () => state.now;
  const answers = new Map<string, DeviceAnswer>();
  const heard = new Map<string, (answer: DeviceAnswer) => void>();
  const lines: string[] = [];
  const reports: { botId: string; allowed: boolean }[] = [];
  const file = join(folder, "device.json");
  const consents = new Consents(file, "machine", () => undefined);
  const runs = new Runs();
  let push: (message: unknown) => void = () => undefined;
  let streams = 0;
  const workspace = new DeviceWorkspace({
    server,
    development,
    account: async () => state.account,
    open: async () => {
      streams += 1;
      const waiting: unknown[] = [];
      let wake = () => undefined as void;
      push = (message) => {
        waiting.push(message);
        wake();
      };
      return (async function* () {
        for (;;) {
          while (waiting.length > 0) yield waiting.shift();
          await new Promise<void>((resolve) => (wake = resolve));
        }
      })();
    },
    answer: async (answer) => {
      answers.set(answer.id, answer);
      heard.get(answer.id)?.(answer);
    },
    report: async ({ botId, allowed }) => {
      if (!state.takes) throw new Error("offline");
      reports.push({ botId, allowed });
    },
    changed: () => undefined,
    botName: async (id) => (id === "ghost" ? null : id),
    ask: async (question, at) => {
      state.boxes.push({ ...question, window: at });
      await state.during();
      state.now += state.looks;
      return state.button;
    },
    runsHere: () => false,
    machine: {
      shell: "/bin/bash",
      home,
      env: () => ({ HOME: home, PATH: "/usr/bin:/bin", TMPDIR: home }),
    },
    consents,
    questions: new Questions(now),
    runs,
    log: (line) => lines.push(line),
    now,
  });
  const { mkdirSync } = await import("node:fs");
  mkdirSync(home);
  const ended = workspace.run();
  t.after(async () => {
    workspace.stop();
    await ended;
    rmSync(folder, { recursive: true, force: true });
  });
  await settled();

  let count = 0;
  /** Sends one message and waits for its answer. */
  const say = (message: Record<string, unknown>): Promise<DeviceAnswer> => {
    const id = `m${(count += 1)}`;
    const answer = new Promise<DeviceAnswer>((resolve) => heard.set(id, resolve));
    push({ id, ...message });
    return answer;
  };
  const rule = async (value = "people") => {
    push({ type: "rule", value, home: HOME });
    await settled();
  };
  const turn = async (place: { botId: string; topic: string | null } = ada) => {
    const given = workspace.mark(place, window);
    assert.ok(given);
    const said = await say({ type: "confirm", mark: given.mark, ...place });
    assert.deepEqual("result" in said && said.result, { confirmed: true });
    return { ...place, turn: markDigest(given.mark) };
  };
  const request = (method: string, at: object, params: object) =>
    say({ type: "request", method: `device.${method}`, params, ...at });
  const grant = async (at: object) => {
    const said = await request("authorize", at, { tool: "terminal", summary: "s", detail: "ls ~" });
    return "result" in said ? String(said.result.grant ?? "") : "";
  };
  const exec = (at: object, given: string, command = "echo ran >> ran", over = {}) =>
    request("exec", at, { exec_id: `e${(count += 1)}`, grant: given, command, ...over });
  const ran = () => existsSync(join(home, "ran"));
  const asked = { server, account: "u1", bot: "ada", computer: consents.computer(server) };
  return {
    answers,
    asked,
    consents,
    ended,
    exec,
    file,
    folder,
    grant,
    home,
    lines,
    push,
    ran,
    reports,
    request,
    rule,
    runs,
    say,
    state,
    streams: () => streams,
    turn,
    workspace,
  };
}
const settled = async () => {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve));
};
const refused = (answer: DeviceAnswer) => ("error" in answer ? answer.error.code : answer.result);

test("the end of a turn closes its question and keeps no late yes", async (t) => {
  const { asked, consents, grant, push, request, rule, state, turn } = await computer(t);
  await rule();
  const first = await turn();
  state.during = async () => {
    push({ type: "over", turn: first.turn });
    await settled();
  };
  assert.equal(await grant(first), "");
  assert.equal(state.boxes.length, 1);
  assert.equal(consents.answer(asked), null);
  assert.ok("error" in (await request("authorize", first, {})), "a turn that is over asks again");
});

test("what the person allowed or took back is told to the workspace, once it answers", async (t) => {
  const { asked, consents, grant, reports, rule, state, turn, workspace } = await computer(t);
  await rule();
  assert.ok(await grant(await turn()));
  assert.deepEqual(reports, [{ botId: "ada", allowed: true }]);

  state.takes = false;
  workspace.setAllowed("ada", false);
  await settled();
  assert.deepEqual(workspace.answers(), [{ bot: "ada", allowed: false }]);
  state.takes = true;
  await rule();
  assert.equal(reports.length, 1, "the same stream says nothing twice");
  workspace.signInChanged();
  workspace.setAllowed("ada", true);
  assert.equal(consents.answer(asked), false, "allowed while the workspace is away");
  await wait(1_100);
  await rule();
  assert.deepEqual(reports.at(-1), { botId: "ada", allowed: false });

  // Another person's sign-in hears nothing of it and sees none of the answers.
  state.takes = false;
  workspace.setAllowed("ada", true);
  assert.equal(consents.answer(asked), true);
  state.takes = true;
  state.account = "u2";
  workspace.signInChanged();
  await wait(1_100);
  await rule();
  assert.equal(reports.length, 2);
  assert.deepEqual(workspace.answers(), []);
});

test("a person's yes lets one Bot's turn run commands, and is asked for once", async (t) => {
  const { exec, grant, home, runs, state, rule, turn } = await computer(t);
  await rule();
  const first = await turn();
  const given = await grant(first);
  assert.match(given, /^[0-9a-f]{64}$/);
  assert.deepEqual(state.boxes, [{ host: "one.example", bot: "ada", command: "ls ~", window }]);
  const done = await exec(first, given, "echo hello; echo x > made", { exec_id: "e1" });
  assert.deepEqual("result" in done && done.result, {
    output: "hello\n",
    exit_code: 0,
    truncated: false,
  });
  assert.equal(readFileSync(join(home, "made"), "utf8"), "x\n");
  assert.deepEqual(
    runs.read().map(({ bot, command, result }) => [bot, command, result]),
    [["ada", "ls ~", 0]],
  );
  await exec(first, given, "exit 3");
  assert.equal(runs.read().length, 1, "the scripts of one call are one entry");
  assert.deepEqual(runs.read()[0]?.scripts, ["echo hello; echo x > made", "exit 3"]);
  assert.equal(runs.read()[0]?.result, 3);
  assert.ok(await grant(await turn()));
  assert.equal(state.boxes.length, 1, "one question for each Bot");
  assert.ok(await grant(await turn({ botId: "bora", topic: null })));
  assert.equal(state.boxes.length, 2);
});

test("nothing runs when one thing it stands on is missing", async (t) => {
  type Computer = Awaited<ReturnType<typeof computer>>;
  type At = { botId: string; topic: string | null; turn: string };
  /** Each takes one thing away and sends the command. */
  const missing: Record<string, (c: Computer, at: At, given: string) => Promise<DeviceAnswer>> = {
    "a rule younger than 30 s": async (c, at, given) => {
      c.state.now += 30_000;
      return c.exec(at, given);
    },
    "the rule `people`": async (c, at, given) => {
      await c.rule("workspace");
      return c.exec(at, given);
    },
    "a rule again after another one": async (c, at, given) => {
      await c.rule("one");
      await c.rule();
      return c.exec(at, given);
    },
    "a grant": (c, at) => c.exec(at, "5f0c1a52-7a1e-4d0e-9c0b-6f0f4f1f2a11"),
    "a grant of this turn": async (c, _at, given) => c.exec(await c.turn({ ...ada }), given),
    "a grant that was not given back": async (c, at, given) => {
      assert.deepEqual(refused(await c.request("release", at, { grant: given })), {
        released: true,
      });
      return c.exec(at, given);
    },
    "this conversation": (c, at, given) => c.exec({ ...at, topic: "t2" }, given),
    "this Bot": (c, at, given) => c.exec({ ...at, botId: "bora" }, given),
    "a mark given here": (c, at, given) => c.exec({ ...at, turn: markDigest("other") }, given),
    "a turn that is not over": async (c, at, given) => {
      await c.grant(await c.turn());
      return c.exec(at, given);
    },
    "four hours at most": async (c, at, given) => {
      await c.rule();
      for (let passed = 0; passed < 4 * 60 * MINUTE; passed += 25_000) {
        c.state.now += 25_000;
        await c.rule();
      }
      return c.exec(at, given);
    },
    "the yes": async (c, at, given) => {
      c.consents.withdraw(SERVER);
      return c.exec(at, given);
    },
    "a yes that was not turned off": async (c, at, given) => {
      c.workspace.setAllowed("ada", false);
      return c.exec(at, given);
    },
    "a turn nobody stopped": async (c, at, given) => {
      c.workspace.stopEverything();
      return c.exec(at, given);
    },
  };
  const why: Record<string, RegExp> = {
    "a rule younger than 30 s": /does not know the workspace's rule/,
    "the rule `people`": /keeps Bots off/,
    "a rule again after another one": /turn is over/,
    "a grant": /not allowed this in this turn/,
    "a grant of this turn": /not allowed this in this turn/,
    "a grant that was not given back": /not allowed this in this turn/,
    "this conversation": /did not start on this computer/,
    "this Bot": /did not start on this computer/,
    "a mark given here": /did not start on this computer/,
    "a turn that is not over": /turn is over/,
    "four hours at most": /not allowed this in this turn/,
    "the yes": /not allowed this Bot/,
    "a yes that was not turned off": /turn is over/,
    "a turn nobody stopped": /turn is over/,
  };
  for (const [what, send] of Object.entries(missing))
    await t.test(what, async (t) => {
      const c = await computer(t);
      await c.rule();
      const at = await c.turn();
      const given = await c.grant(at);
      assert.ok(given);
      const said = await send(c, at, given);
      assert.equal(refused(said), 4403);
      assert.match("error" in said ? said.error.message : "", why[what] ?? /never/);
      assert.equal(c.ran(), false);
      assert.equal(c.runs.read().length, 0);
    });
  await t.test("with all of it, it runs", async (t) => {
    const c = await computer(t);
    await c.rule();
    const at = await c.turn();
    await c.exec(at, await c.grant(at));
    assert.equal(c.ran(), true);
  });
});

test("a yes for another address, account or computer opens nothing", async (t) => {
  const { asked, consents, grant, rule, state, turn } = await computer(t, { button: null });
  consents.set({ ...asked, server: "https://two.example" }, true);
  consents.set({ ...asked, account: "u2" }, true);
  consents.set({ ...asked, bot: "bora" }, true);
  await rule();
  assert.equal(await grant(await turn()), "");
  assert.equal(state.boxes.length, 1, "it asks");
  consents.set(asked, true);
  assert.ok(await grant(await turn()));
});

test("a rule against people's computers takes every yes back", async (t) => {
  const { asked, consents, rule } = await computer(t);
  consents.set(asked, true);
  await rule();
  assert.equal(consents.answer(asked), true);
  await rule("workspace");
  assert.equal(consents.answer(asked), null);
});

test("a mark serves one message, one Bot and one conversation, for who is signed in", async (t) => {
  const { asked, consents, rule, say, state, workspace } = await computer(t);
  assert.equal(workspace.mark(ada, window), null, "before the rule");
  await rule();
  const topic = { botId: "ada", topic: "t1" };
  const confirm = async (mark: string, place: object) => {
    const said = await say({ type: "confirm", mark, ...place });
    return "result" in said && said.result.confirmed;
  };
  const mark = () => {
    const given = workspace.mark(topic, window);
    assert.ok(given);
    assert.match(given.computer, /^[0-9a-f]{32}$/);
    assert.match(given.mark, /^[0-9a-f]{64}$/);
    return given.mark;
  };
  const good = mark();
  assert.equal(await confirm(good, topic), true);
  assert.equal(await confirm(good, topic), false, "once");
  assert.equal(await confirm("0".repeat(64), topic), false);
  assert.equal(await confirm(mark(), { ...topic, topic: null }), false);
  const swapped = mark();
  assert.equal(await confirm(swapped, { ...topic, botId: "bora" }), false);
  assert.equal(await confirm(swapped, topic), false, "a wrong guess spends it");
  const old = mark();
  state.now += 10 * MINUTE;
  await rule();
  assert.equal(await confirm(old, topic), false);
  const off = mark();
  consents.set(asked, false);
  assert.equal(await confirm(off, topic), false, "a Bot that is off is not offered this computer");
  consents.set(asked, true);

  for (const account of ["u1", "u2"]) {
    const before = mark();
    state.account = account;
    workspace.signInChanged();
    assert.equal(workspace.mark(topic, window), null);
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    await rule();
    assert.equal(await confirm(before, topic), false, `${account} signed in anew`);
    assert.equal(await confirm(mark(), topic), true);
  }
  const marks = new Marks();
  assert.equal(marks.use(marks.give(topic, "u1", window), topic, "u2"), null);
  assert.equal(marks.use(marks.give(topic, "u1", window), topic, "u1"), window);
});

test("a no is kept, and what was no answer refuses this turn alone", async (t) => {
  const c = await computer(t, { button: 0 });
  await c.rule();
  const denied = async (at: object) =>
    refused(await c.request("authorize", at, { tool: "terminal", summary: "s", detail: "d" }));
  const no = { denied: true, reason: "The person has not allowed this Bot on this computer" };
  const [one, two] = [await c.turn(), await c.turn({ ...ada, topic: "t1" })];
  assert.deepEqual(await denied(one), no);
  assert.deepEqual(await denied(two), no);
  assert.equal(c.state.boxes.length, 1, "it cannot ask again and again");
  assert.equal(c.consents.answer(c.asked), false);

  // A key meant for the message being typed, or no window to ask in.
  const bora = { botId: "bora", topic: null };
  for (const [button, looks] of [
    [0, 300],
    [1, 300],
    [null, 5_000],
  ] as const) {
    Object.assign(c.state, { button, looks });
    c.state.boxes = [];
    const at = await c.turn(bora);
    assert.deepEqual(await denied(at), no);
    assert.deepEqual(await denied(at), no);
    assert.equal(c.state.boxes.length, 1);
    assert.equal(c.consents.answer({ ...c.asked, bot: "bora" }), null);
  }
  Object.assign(c.state, { button: 1, looks: 5_000 });
  assert.deepEqual(await denied(await c.turn({ botId: "ghost", topic: null })), no);
  assert.ok(await c.grant(await c.turn(bora)));
});

test("an answer after its turn, rule or sign-in ended is not kept", async (t) => {
  const ends: Record<string, (c: Awaited<ReturnType<typeof computer>>) => void | Promise<void>> = {
    "a later turn": async (c) => {
      const at = await c.turn();
      void c.request("release", at, { grant: "x" });
      void c.request("authorize", at, { tool: "terminal", summary: "later" });
      await settled();
    },
    "another rule": (c) => c.rule("one"),
    "a stop": (c) => c.workspace.stopEverything(),
    "another sign-in": (c) => c.workspace.signInChanged(),
    "a removed workspace": (c) => c.workspace.stop(),
    "a rule grown old": (c) => void (c.state.now += 30_000),
  };
  for (const [what, end] of Object.entries(ends))
    await t.test(what, async (t) => {
      const c = await computer(t);
      await c.rule();
      const at = await c.turn();
      c.state.during = () => {
        c.state.during = () => undefined;
        // The later turn's own question would be answered too; here only the first one's counts.
        c.state.button = null;
        const answer = 1;
        return Promise.resolve(end(c)).then(() => void (c.state.button = answer));
      };
      const first = c.request("authorize", at, { tool: "terminal", summary: "s", detail: "d" });
      if (what !== "another sign-in" && what !== "a removed workspace")
        assert.equal(refused(await first), 4403);
      else await new Promise((resolve) => setTimeout(resolve, 50));
      if (what !== "a later turn") assert.equal(c.consents.answer(c.asked), null);
    });
});

test("two requests of one Bot share one question", async (t) => {
  const c = await computer(t);
  await c.rule();
  const [one, two] = [await c.turn(), await c.turn({ ...ada, topic: "t1" })];
  const grants = await Promise.all([c.grant(one), c.grant(two), c.grant(one)]);
  assert.ok(grants.every(Boolean) && new Set(grants).size === 3);
  assert.equal(c.state.boxes.length, 1);
});

test("a turn asks for work for 30 minutes after its message", async (t) => {
  const { exec, grant, ran, request, state, rule, turn } = await computer(t);
  await rule();
  const at = await turn();
  const given = await grant(at);
  await rule();
  for (let passed = 0; passed < 30 * MINUTE; passed += 25_000) {
    state.now += 25_000;
    await rule();
  }
  const late = await request("authorize", at, { tool: "x", summary: "s" });
  assert.match("error" in late ? late.error.message : "", /sent too long ago/);
  await exec(at, given);
  assert.equal(ran(), true, "what it was given holds on");
});

test("a running command ends with whatever it stands on", async (t) => {
  type Computer = Awaited<ReturnType<typeof computer>>;
  const ends: Record<string, (c: Computer, at: object) => unknown> = {
    "the server's cancel": (c, at) => c.request("cancel", { ...at, turn: "" }, { exec_id: "long" }),
    "another rule": (c) => c.rule("one"),
    "the Bot turned off": (c) => c.workspace.setAllowed("ada", false),
    "a stop of everything": (c) => c.workspace.stopEverything(),
    "another sign-in": (c) => c.workspace.signInChanged(),
    "a removed workspace": (c) => c.workspace.stop(),
    "the conversation's next turn": async (c) => c.grant(await c.turn()),
  };
  for (const [what, end] of Object.entries(ends))
    await t.test(what, async (t) => {
      const c = await computer(t);
      await c.rule();
      const at = await c.turn();
      const script = `(trap '' TERM; sh -c 'echo $PPID' > pid; while :; do sleep 0.1; done) & wait`;
      void c.exec(at, await c.grant(at), script, { exec_id: "long" });
      const file = join(c.home, "pid");
      while (!existsSync(file) || !readFileSync(file, "utf8").trim()) await wait(20);
      const pid = Number(readFileSync(file, "utf8"));
      assert.equal(c.runs.read()[0]?.result, null);
      const from = Date.now();
      await end(c, at);
      while (alive(pid) && Date.now() - from < 3_000) await wait(20);
      assert.equal(alive(pid), false);
      while (c.runs.read()[0]?.result === null && Date.now() - from < 3_000) await wait(20);
      assert.equal(c.runs.read()[0]?.result, 130);
    });
});

test("a command is cancelled only from its own conversation", async (t) => {
  const c = await computer(t);
  await c.rule();
  const at = await c.turn();
  const long = c.exec(at, await c.grant(at), "sleep 5", { exec_id: "long" });
  await settled();
  const cancel = (place: object) =>
    c.request("cancel", { ...place, turn: "" }, { exec_id: "long" });
  assert.deepEqual(refused(await cancel({ ...ada, topic: "t9" })), { cancelled: false });
  assert.deepEqual(refused(await cancel({ botId: "bora", topic: null })), { cancelled: false });
  assert.deepEqual(refused(await cancel(ada)), { cancelled: true });
  const done = await long;
  assert.equal("result" in done && done.result.exit_code, 130);
});

test("signing out for the person ends the work and shows nothing of it", async (t) => {
  const c = await computer(t);
  await c.rule();
  const at = await c.turn();
  const long = c.exec(at, await c.grant(at), "sleep 30");
  await settled();
  assert.equal(c.workspace.answers().length, 1);
  c.state.account = null;
  c.workspace.forget();
  c.runs.clear();
  await long;
  assert.deepEqual([c.workspace.answers(), c.runs.read(), c.runs.running], [[], [], 0]);
  assert.equal(c.workspace.mark(ada, window), null);
});

test("only an address that proves which machine answers is linked", async (t) => {
  for (const server of [
    "http://192.168.1.5:5732",
    "http://office.local",
    "http://localhost:5732",
  ]) {
    const c = await computer(t, { server });
    c.consents.set(c.asked, true);
    await c.rule();
    assert.equal(c.streams(), 0, server);
    assert.equal(c.workspace.standing(), "plain");
    assert.equal(c.workspace.mark(ada, window), null);
    assert.deepEqual(c.workspace.answers(), []);
  }
  const lan = await computer(t, { server: "http://192.168.1.5:5732", development: true });
  assert.equal(lan.workspace.standing(), "plain");
  for (const at of [{ server: SERVER }, { server: "http://localhost:5732", development: true }]) {
    const c = await computer(t, at);
    await c.rule();
    assert.equal(c.workspace.standing(), "open", at.server);
    assert.ok(c.workspace.mark(ada, window));
  }
});

test("no log and no file holds a command, its output, a mark or a grant", async (t) => {
  const c = await computer(t);
  await c.rule();
  const at = await c.turn();
  const given = await c.grant(at);
  await c.exec(at, given, "echo out-secret # command-secret", { stdin: "in-secret" });
  await c.exec(at, "forged-secret", "echo command-secret");
  await c.request("exec", at, { exec_id: 7, command: "command-secret" });
  await c.request("screen-secret", at, {});
  const secrets = new RegExp(`secret|${given}|${at.turn}`);
  assert.ok(c.lines.length > 0);
  assert.doesNotMatch(c.lines.join("\n"), secrets);
  assert.deepEqual(readdirSync(c.folder).sort(), ["device.json", "home"]);
  assert.deepEqual(readdirSync(c.home), []);
  assert.doesNotMatch(readFileSync(c.file, "utf8"), secrets);
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
