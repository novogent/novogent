import assert from "node:assert/strict";
import { test } from "node:test";

import {
  doneLabel,
  durationParts,
  onPersonsComputer,
  stepDetail,
  stepEvent,
  stepFamily,
  stepLabel,
} from "./steps.ts";

test("a step is on the person's computer only when a tool that takes a device names theirs", () => {
  assert.equal(onPersonsComputer({ tool: "terminal", args: { device: "user" } }), true);
  assert.equal(onPersonsComputer({ tool: "terminal", args: { device: "agent" } }), false);
  assert.equal(onPersonsComputer({ tool: "terminal" }), false);
  assert.equal(onPersonsComputer({ tool: "web_search", args: { device: "user" } }), false);
});

test("a Novogent action that changed a company page shows as a line opening that page", () => {
  const action = (name: string, status = "done") =>
    stepEvent({ tool: "run_novogent_action", status, args: { action: name } });
  assert.deepEqual(action("goals.save"), {
    event: "goal",
    title: null,
    page: { path: "/company/goals", kind: "company-goals", botId: null },
  });
  assert.deepEqual(
    stepEvent({
      tool: "run_novogent_action",
      status: "done",
      args: { action: "routines.create", name: "Morning report" },
    }),
    {
      event: "routine",
      title: "Morning report",
      page: { path: "/routines", kind: "routines", botId: null },
    },
  );
  const lesson = "lesson-0123456789abcdef";
  assert.deepEqual(
    stepEvent({
      tool: "run_novogent_action",
      status: "done",
      args: { action: "lessons.finish", lesson },
    }),
    { event: "lesson", title: null, lesson },
  );
  assert.equal(action("lessons.finish"), null, "a lesson nobody named has no card");
  assert.equal(action("goals.save", "error"), null, "a failed change shows no line");
  assert.equal(action("goals.state"), null, "a read changes nothing");
});

test("work handed over in parts shows as a plan of its moment, and one card as no line", () => {
  const step = { tool: "assign_work", status: "done", at: 1000 };
  assert.deepEqual(stepEvent({ ...step, args: { title: " Friday report " } }), {
    event: "plan",
    title: "Friday report",
    at: 1000,
  });
  assert.equal(stepEvent({ ...step, args: { title: "Friday report", assignee: "ada" } }), null);
});

test("tools map to families the person reads, never to the tool's own name", () => {
  assert.equal(stepFamily("terminal"), "command");
  assert.equal(stepFamily("read_file"), "read");
  assert.equal(stepFamily("browser_exec"), "browser");
  assert.equal(stepFamily("todo_list"), "plan");
  assert.equal(stepFamily("delegate_task"), "helpers");
  assert.equal(stepFamily("ask_teammate"), "message");
  assert.equal(stepFamily("run_novogent_action"), "workspace");
  assert.equal(stepFamily("mcp_github_create_issue"), "other");
});

test("a finished call says what it did, and a connection's own tool keeps its name", () => {
  assert.deepEqual(doneLabel("raise_card", false), { key: "steps.bring.done" });
  assert.deepEqual(doneLabel("ask_teammate", true), { key: "steps.message.failed" });
  assert.deepEqual(doneLabel("mcp_github_create_issue", false), {
    name: "Mcp github create issue",
  });
});

test("the detail comes from the step's arguments", () => {
  assert.equal(
    stepDetail({ tool: "read_file", args: { path: "/srv/work/notes/plan.md" } }),
    "plan.md",
  );
  assert.equal(
    stepDetail({ tool: "web_search", args: { query: "  oat milk\nprices " } }),
    "oat milk prices",
  );
  assert.equal(
    stepDetail({ tool: "web_extract", args: { url: "https://www.example.com/a" } }),
    "example.com",
  );
  assert.equal(stepDetail({ tool: "mcp_x", label: "Creating an issue" }), "Creating an issue");
  assert.equal(stepDetail({ tool: "todo_list", context: "planning 3 task(s)" }), undefined);
  assert.equal(
    stepDetail({
      tool: "text_to_speech",
      args: { text: "Good morning" },
      label: "Generating speech",
    }),
    "Good morning",
  );
  const long = stepDetail({ tool: "terminal", args: { command: "x".repeat(200) } });
  assert.equal(long?.length, 80);
});

test("a label is a key per family and phase", () => {
  assert.deepEqual(stepLabel({ tool: "search_files", args: { pattern: "invoice" } }, "running"), {
    key: "steps.searchFiles.running",
    detail: "invoice",
  });
  assert.equal(stepLabel({ tool: "terminal" }, "failed").key, "steps.command.failed");
});

test("durations read in seconds, minutes, then whole hours with their minutes", () => {
  const said = (seconds: number) =>
    durationParts(seconds)
      .map(({ unit, value }) => `${value}${unit}`)
      .join(" ");
  assert.deepEqual([0.2, 19.4, 59.8, 150].map(said), ["1s", "19s", "1m", "3m"]);
  assert.deepEqual([3599, 3900, 7200].map(said), ["1h", "1h 5m", "2h"]);
});

test("a routine step names its routine, never Hermes's own English label", () => {
  const create = {
    tool: "cronjob_manage",
    args: { action: "create", name: "Morning summary" },
    label: "Scheduling",
  };
  assert.equal(stepDetail(create), "Morning summary");
  assert.equal(
    stepDetail({ tool: "cronjob_manage", args: { action: "list" }, label: "Scheduling" }),
    undefined,
  );
});
