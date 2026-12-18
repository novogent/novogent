import assert from "node:assert/strict";
import { test } from "node:test";

import { durationParts, stepDetail, stepEvent, stepFamily, stepLabel } from "./steps.ts";

test("a Novogent action that changed a company page shows as a line opening that page", () => {
  const action = (name: string, status = "done") =>
    stepEvent({ tool: "run_novogent_action", status, args: { action: name } });
  assert.deepEqual(action("goals.save"), {
    event: "goal",
    title: null,
    page: { path: "/company/goals", kind: "company-goals", botId: null },
  });
  assert.equal(action("goals.save", "error"), null, "a failed change shows no line");
  assert.equal(action("goals.state"), null, "a read changes nothing");
});

test("tools map to families the person reads, never to the tool's own name", () => {
  assert.equal(stepFamily("terminal"), "command");
  assert.equal(stepFamily("read_file"), "read");
  assert.equal(stepFamily("browser_exec"), "browser");
  assert.equal(stepFamily("todo_list"), "plan");
  assert.equal(stepFamily("delegate_task"), "helpers");
  assert.equal(stepFamily("mcp_github_create_issue"), "other");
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

test("durations read in seconds, minutes, then hours", () => {
  assert.deepEqual(durationParts(0.2), { unit: "s", value: 1 });
  assert.deepEqual(durationParts(19.4), { unit: "s", value: 19 });
  assert.deepEqual(durationParts(150), { unit: "m", value: 3 });
  assert.deepEqual(durationParts(5400), { unit: "h", value: 1.5 });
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
