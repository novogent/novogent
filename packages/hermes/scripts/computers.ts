// Checks people's computers behind a Bot's chats (ADR-031) on the development Hermes with the fake
// model: each chat's request reaches the connection of its own computer and no other, the
// description that names nobody still resolves paths in every file tool, a stop, a withdrawal and
// a second opening do what Hermes documents, and the workspace's rule keeps every request back. No
// command runs: the answers here are made up, and what Hermes sent is only read.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

import { company, HermesHub, type DeviceConnection, type DeviceRequest } from "../src/index";
import type { BotEvent } from "../src/index";

/** The home the made-up computers answer; nothing on this machine is there. */
const HOME = "/home/novogent-contract";
const TURN_MS = 90_000;

class Failed extends Error {}
const check = (ok: unknown, message: string) => {
  if (!ok) throw new Failed(message);
};

/** A computer that writes down what it is asked and runs none of it. */
class PretendComputer {
  readonly id = `contract-${randomBytes(8).toString("hex")}`;
  readonly asked: DeviceRequest[] = [];
  /** Keeps `device.exec` unanswered, as a long command would. */
  hold = false;
  connection: DeviceConnection | null = null;

  answer = async (request: DeviceRequest, signal: AbortSignal) => {
    this.asked.push(request);
    switch (request.method) {
      case "device.authorize":
        return { grant: `grant-${this.id}`, scope: "once", expires_in_s: 600 };
      case "device.exec":
        if (this.hold)
          await new Promise<void>((resolve) =>
            signal.addEventListener("abort", () => resolve(), { once: true }),
          );
        return request.params.command.includes("echo $HOME")
          ? { output: `${HOME}\n`, exit_code: 0 }
          : { output: "made up", exit_code: 0 };
      case "device.cancel":
        return { cancelled: true };
      case "device.release":
        return { released: true };
    }
  };

  get commands(): string[] {
    return this.asked.flatMap((each) =>
      each.method === "device.exec" ? [each.params.command + (each.params.stdin ?? "")] : [],
    );
  }
}

/** A command names the file under the home the computer gave, or by itself after entering `~`. */
const inHome = (command: string) =>
  command.includes(`'${HOME}/notes.txt'`) ||
  (command.includes("builtin cd -- ~ ") && command.includes("'notes.txt'"));

/** The problems found; empty when Hermes does what the device connection relies on. */
export async function computerProblems(profile: string): Promise<string[]> {
  const lines: string[] = [];
  const hub = await HermesHub.fromEnv(process.env, {
    client: { name: "novogent", version: "0.0.1" },
    cwd: process.env.NOVOGENT_WORKSPACE,
    log: (line) => lines.push(line),
  });
  const bot = hub.bot(profile);
  const topics: string[] = [];
  const rule = company.companyFilePath(hub, "work-place.json");
  const before = existsSync(rule) ? readFileSync(rule, "utf8") : null;
  const setRule = (value: string) =>
    company.writeCompanyFile(hub, "work-place.json", `${JSON.stringify({ value })}\n`);

  const topic = async () => {
    const { id } = await bot.createTopic(`computers ${randomBytes(3).toString("hex")}`);
    topics.push(id);
    await bot.open(id);
    return id;
  };
  /** Runs one tool call with the fake model and returns the reply, which repeats the answer. */
  const calls = async (id: string, tool: string, args: object): Promise<string> => {
    const { promise, resolve } = Promise.withResolvers<BotEvent & { type: "turn.complete" }>();
    const stop = bot.subscribe((event) => {
      if (event.type === "turn.complete" && bot.belongsTo(event, id)) resolve(event);
    });
    try {
      const input = JSON.stringify(tool === "clarify" ? args : { ...args, device: "user" });
      await bot.send(`[[scenario: call ${tool}|${input}]]`, { topic: id });
      const late = sleep(TURN_MS, null, { ref: false });
      const done = await Promise.race([promise, late]);
      if (!done) throw new Failed(`the turn that called ${tool} did not end`);
      return done.text ?? "";
    } finally {
      stop();
    }
  };
  const put = async (id: string, computer: PretendComputer) => {
    computer.connection = await bot.openComputer(
      { id: computer.id, os: "linux", arch: "x64" },
      id,
      computer.answer,
    );
  };

  try {
    const [first, second, bare] = [await topic(), await topic(), await topic()];
    const [one, two] = [new PretendComputer(), new PretendComputer()];
    await Promise.all([put(first, one), put(second, two)]);

    // Two computers on two chats of one Bot, at the same time.
    await Promise.all([
      calls(first, "terminal", { command: "echo for-one" }),
      calls(second, "terminal", { command: "echo for-two" }),
    ]);
    check(
      one.commands.some((command) => command.includes("for-one")),
      "one: got no command",
    );
    check(
      two.commands.some((command) => command.includes("for-two")),
      "two: got no command",
    );
    check(!one.commands.join().includes("for-two"), "one: got the other chat's command");
    check(!two.commands.join().includes("for-one"), "two: got the other chat's command");
    const sent = [one.asked.length, two.asked.length];
    await calls(bare, "terminal", { command: "echo for-nobody" });
    check(
      one.asked.length === sent[0] && two.asked.length === sent[1],
      "a chat without a computer reached one",
    );

    // A question to the person goes to both connections, and the computer's leaves it to the other.
    const { promise: answered, resolve: tell } = Promise.withResolvers<boolean>();
    const stopAsking = bot.subscribe((event) => {
      if (event.type === "ask.open" && bot.belongsTo(event, first) && event.ask.kind === "question")
        void bot
          .respond(event.ask.id, {
            kind: "question",
            answers: Object.fromEntries(event.ask.questions.map(({ id }) => [id, "the blue one"])),
          })
          .then(tell);
    });
    const told = await calls(first, "clarify", { questions: [{ question: "Which one?" }] });
    stopAsking();
    check(
      /the blue one/.test(told) && (await Promise.race([answered, sleep(1_000, false)])),
      `a person's answer did not reach a chat that has a computer: ${told}`,
    );

    // Each file tool resolves a path of the home folder and a bare name on the computer itself.
    for (const [tool, args] of [
      ["read_file", {}],
      ["write_file", { content: "text" }],
      ["patch", { old_string: "a", new_string: "b" }],
      ["search_files", { pattern: "a" }],
    ] as const)
      for (const path of ["~/notes.txt", "notes.txt"]) {
        const from = one.commands.length;
        await calls(first, tool, { path, ...args });
        const commands = one.commands.slice(from);
        check(
          commands.some(inHome) && !commands.some((command) => command.includes("'/notes.txt'")),
          `${tool}: ${path} was not looked for in the computer's home folder`,
        );
      }

    // A stopped turn cancels its command by name.
    one.hold = true;
    const from = one.asked.length;
    const stopped = calls(first, "terminal", { command: "echo held" });
    const until = async (found: () => boolean, what: string) => {
      for (const end = Date.now() + TURN_MS; !found(); await sleep(100))
        check(Date.now() < end, what);
    };
    const held = () =>
      one.asked
        .slice(from)
        .find((each) => each.method === "device.exec" && each.params.command.includes("echo held"));
    await until(() => held() !== undefined, "the held command never arrived");
    await bot.interrupt(first);
    const cancelled = () => one.asked.find((each) => each.method === "device.cancel");
    await until(() => cancelled() !== undefined, "a stopped turn cancelled nothing");
    await stopped.catch(() => undefined);
    const [command, cancel] = [held(), cancelled()];
    check(
      command?.method === "device.exec" &&
        cancel?.method === "device.cancel" &&
        command.params.exec_id === cancel.params.exec_id,
      "the stop named another command",
    );
    one.hold = false;

    // Withdrawn, the chat's calls reach no computer; opened again with the same ID, they do.
    await one.connection?.close();
    let quiet = one.asked.length;
    await calls(first, "terminal", { command: "echo withdrawn" });
    check(one.asked.length === quiet, "a withdrawn computer was asked");
    await put(first, one);
    await calls(first, "terminal", { command: "echo again" });
    check(one.commands.join().includes("echo again"), "the computer opened again got no command");

    // Under the rule Novogent's plugin refuses before Hermes chooses a computer.
    for (const value of ["one", "workspace"]) {
      await setRule(value);
      quiet = one.asked.length;
      const reply = await calls(first, "terminal", { command: `echo under-${value}` });
      check(one.asked.length === quiet, `under the rule "${value}" the computer was asked`);
      check(/Bots work/.test(reply), `under the rule "${value}" the reply does not say why`);
    }
    // The shared connection writes down every request it declines.
    check(
      !lines.some((line) => line.includes("not answered: device.")),
      "the Bot's shared connection was asked",
    );
    return [];
  } catch (error) {
    return [error instanceof Failed ? error.message : `failed: ${String(error)}`];
  } finally {
    await company.writeCompanyFile(hub, "work-place.json", before ?? '{"value":"people"}\n');
    for (const id of topics) await bot.deleteTopic(id).catch(() => undefined);
    await hub.close();
  }
}
