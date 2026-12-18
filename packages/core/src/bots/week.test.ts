import assert from "node:assert/strict";
import { test } from "node:test";

import { hueName, nextHue } from "./hues.ts";
import { arrangeModels, canThink, prettyModel } from "./models.ts";
import { busiestDay, weekDayKey, summarizeWeek, toolKind } from "./week.ts";

const now = new Date(2026, 10, 28, 15, 0);
const at = (daysBack: number, hour = 10) => new Date(2026, 10, 28 - daysBack, hour).getTime();

test("the week counts the person's messages per local day, today last", () => {
  const week = summarizeWeek(
    {
      messages: [at(0), at(0, 9), at(2), at(6), at(7), at(30)],
      tools: [],
      costs: [],
    },
    now,
  );
  assert.ok(week);
  assert.equal(week.days.length, 7);
  assert.equal(week.days[6]?.key, weekDayKey(now));
  assert.deepEqual(
    week.days.map((d) => d.messages),
    [1, 0, 0, 0, 1, 0, 2],
  );
  assert.equal(week.messages, 4, "older messages stay out of the week");
  assert.equal(busiestDay(week.days)?.key, weekDayKey(now));
});

test("a quiet week is no week", () => {
  assert.equal(summarizeWeek({ messages: [at(9)], tools: [], costs: [] }, now), null);
});

test("the month's cost prefers the billed amount and ignores last month", () => {
  const week = summarizeWeek(
    {
      messages: [at(1)],
      tools: [],
      costs: [
        { day: "2026-10-31", estimated: 9, actual: 9 },
        { day: "2026-11-02", estimated: 0.5, actual: 0 },
        { day: "2026-11-20", estimated: 0.25, actual: 0 },
      ],
    },
    now,
  );
  assert.deepEqual(week?.month, { amount: 0.75, estimated: true });
  const billed = summarizeWeek(
    { messages: [at(1)], tools: [], costs: [{ day: "2026-11-03", estimated: 2, actual: 1.5 }] },
    now,
  );
  assert.deepEqual(billed?.month, { amount: 1.5, estimated: false });
});

test("tools fold into the kinds of work a person would name", () => {
  assert.equal(toolKind("web_search"), "web");
  assert.equal(toolKind("browser_click"), "browser");
  assert.equal(toolKind("read_file"), "files");
  assert.equal(toolKind("delegate_task"), "helpers");
  assert.equal(toolKind("clarify"), null);
  const week = summarizeWeek(
    {
      messages: [],
      tools: [
        { name: "web_search", count: 3 },
        { name: "web_extract", count: 2 },
        { name: "terminal", count: 4 },
        { name: "todo_list", count: 1 },
        { name: "memory", count: 2 },
        { name: "clarify", count: 9 },
      ],
      costs: [],
    },
    now,
  );
  assert.deepEqual(week?.kinds, [
    { kind: "web", count: 5 },
    { kind: "commands", count: 4 },
    { kind: "memory", count: 2 },
  ]);
});

test("model ids read as people say them", () => {
  assert.equal(prettyModel("gpt-6.1-sol"), "GPT‑6.1 Sol");
  assert.equal(prettyModel("anthropic/claude-opus-5"), "Claude Opus 5");
  assert.equal(prettyModel("claude-sonnet-4-5-20250929"), "Claude Sonnet 4.5");
  assert.equal(prettyModel("llama3.2:3b"), "Llama3.2 3B");
  assert.equal(prettyModel("Qwen3.5-4B-Q4_K_M"), "Qwen3.5 4B");
});

const info = (id: string, reasoning = true) => ({
  id,
  reasoning,
  price: null,
  restingUntil: null,
});

test("pinned models lead the list, a search narrows both, and reasoning follows the model", () => {
  const groups = [
    {
      service: "anthropic",
      name: "Anthropic",
      restingUntil: null,
      signInExpired: false,
      featured: [],
      models: [info("claude-opus-5")],
    },
    {
      service: "local",
      name: "Local",
      restingUntil: null,
      signInExpired: false,
      featured: [],
      models: [info("qwen3-8b", false), info("llama-3")],
    },
  ];
  const list = arrangeModels(groups, [
    "local::qwen3-8b",
    "gone::model",
    "anthropic::claude-opus-5",
  ]);
  assert.deepEqual(
    list.pinned.map((m) => m.id),
    ["qwen3-8b", "claude-opus-5"],
    "a pin whose service is not set up waits",
  );
  assert.equal(list.mixed, true);
  const searched = arrangeModels(groups, ["local::qwen3-8b"], { query: "opus" });
  assert.equal(searched.pinned.length, 0);
  assert.deepEqual(
    searched.groups.map((g) => g.service),
    ["anthropic"],
  );
  assert.equal(canThink(groups, { service: "local", model: "qwen3-8b" }), false);
  assert.equal(canThink(groups, { service: "x", model: "unknown" }), true);
  assert.equal(canThink(groups, null), false);
});

test("a shortlist folds the rest of a service's models until it is opened or searched", () => {
  const groups = [
    {
      service: "openrouter",
      name: "OpenRouter",
      restingUntil: null,
      signInExpired: false,
      featured: ["a/new"],
      models: [info("a/new"), info("a/old"), info("b/older")],
    },
  ];
  const keep = { service: "openrouter", model: "b/older" };
  const folded = arrangeModels(groups, [], { keep });
  assert.deepEqual(
    folded.groups[0]?.models.map((m) => m.id),
    ["a/new", "b/older"],
    "the model in use stays in view",
  );
  assert.equal(folded.groups[0]?.hidden, 1);
  const opened = arrangeModels(groups, [], { open: new Set(["openrouter"]) });
  assert.equal(opened.groups[0]?.models.length, 3);
  assert.equal(opened.groups[0]?.hidden, 0);
  const searched = arrangeModels(groups, [], { query: "old", exclude: [keep] });
  assert.deepEqual(
    searched.groups[0]?.models.map((m) => m.id),
    ["a/old"],
    "a search looks past the shortlist, and an excluded model is not offered",
  );
});

test("every palette hue has its own colour name, and tapping cycles through them", () => {
  const palette = [265, 240, 215, 190, 165, 140, 95, 65, 40, 15, 345, 300];
  assert.equal(new Set(palette.map(hueName)).size, palette.length);
  assert.equal(hueName(268), "indigo");
  assert.equal(nextHue(palette, 300), 265);
  assert.equal(nextHue(palette, 7), 265);
});
