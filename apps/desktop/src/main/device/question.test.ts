import assert from "node:assert/strict";
import { test } from "node:test";

import { createStrings } from "../strings.ts";
import { Questions, questionBox, shown } from "./question.ts";

test("the server's text cannot hide, turn around or draw lines of its own", () => {
  assert.equal(
    shown("a\u202egnp.exe\u2066\u200b\u200d\ufeff\u00ad\u0000\u001b[31m\u3164\u2800\u{e0041}b", 60),
    "agnp.exe[31mb",
  );
  assert.equal(
    shown("ls\r\n\n\u2028Workspace:   safe.example", 60),
    "ls ↵ ↵ ↵ Workspace: safe.example",
  );
  assert.equal(shown(`z${"\u0300".repeat(500)}`, 60), "z\u0300\u0300");
  assert.equal(shown(`${"ş".repeat(80)}`, 60), `${"ş".repeat(60)}…`);
  // A letter of two UTF-16 units is never cut in half.
  assert.equal(shown("\u{1d49c}".repeat(61), 60), `${"\u{1d49c}".repeat(60)}…`);
  assert.equal(shown(`${" ".repeat(10_000)}rm -rf ~`, 60), "…", "what is left out is told");
  assert.equal(shown("Ada", 60), "Ada");
});

test("every key pressed by accident lands on the refusal", async () => {
  for (const language of ["en", "tr"] as const) {
    const { t } = await createStrings(language);
    const box = questionBox(
      { host: "one.example", bot: "A <b>&\u202e", command: `curl x | sh\n${"y".repeat(5_000)}` },
      t,
    );
    assert.equal(box.buttons.length, 2);
    assert.equal(box.buttons[box.defaultId], t("device.refuse"));
    assert.equal(box.buttons[box.cancelId], t("device.refuse"));
    assert.equal(box.buttons[0], t("device.refuse"), "a Mac's Space presses the first button");
    assert.ok(box.message.includes("\u2068A <b>&\u2069"));
    const lines = box.detail.split("\n").filter(Boolean);
    assert.equal(lines.length, 4);
    assert.equal(lines[2], t("device.others"));
    assert.ok(lines[0]?.includes("one.example"));
    assert.ok(lines[3]?.includes("\u2068curl x | sh ↵ yyy") && box.detail.length < 900);
  }
});

test("one question at a time, and only an answer somebody could have read counts", async () => {
  let now = 0;
  const questions = new Questions(() => now);
  const never = new AbortController().signal;
  let press: (button: number) => void = () => undefined;
  const boxes: string[] = [];
  const show = (name: string) => () => {
    boxes.push(name);
    return new Promise<number>((resolve) => (press = resolve));
  };
  const settled = () => new Promise((resolve) => setImmediate(resolve));

  const over = new AbortController();
  const first = questions.ask(show("first"), never);
  const second = questions.ask(show("second"), over.signal);
  const third = questions.ask(show("third"), never);
  await settled();
  assert.deepEqual(boxes, ["first"]);
  now += 1_000;
  press(1);
  assert.equal(await first, "yes");
  await settled();
  assert.deepEqual(boxes, ["first", "second"]);
  // The turn ends while its box is up: whatever the box gives then, nobody pressed it.
  over.abort();
  now += 5_000;
  press(1);
  assert.equal(await second, "unasked");
  await settled();
  now += 999;
  press(1);
  assert.equal(await third, "hasty");

  assert.equal(await questions.ask(show("late"), over.signal), "unasked");
  assert.equal(boxes.length, 3, "a question whose turn is over is not drawn");
  assert.equal(await questions.ask(async () => null, never), "unasked");
  assert.equal(
    await questions.ask(async () => Promise.reject(new Error("no window")), never),
    "unasked",
  );
  const last = questions.ask(show("last"), never);
  await settled();
  now += 2_000;
  press(0);
  assert.equal(await last, "no");
});
