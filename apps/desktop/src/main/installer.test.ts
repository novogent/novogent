import assert from "node:assert/strict";
import { test } from "node:test";

import { Cancelled, type Translate } from "@novogent/installer";

import type { InstallEvent } from "../shared/install.ts";
import { InstallSession } from "./installer.ts";

const t: Translate = (key) => key;

function session() {
  const events: InstallEvent[] = [];
  return { events, run: new InstallSession(t, (event) => events.push(event)) };
}

test("a question takes only an answer that fits it, checked where the flow runs", async () => {
  const { events, run } = session();
  const workspace = run.ui.text("Where?", {
    validate: (value) => (value.startsWith("/") ? undefined : "absolute"),
  });
  const asked = events.find((event) => event.kind === "question");
  assert.ok(asked?.kind === "question");
  assert.deepEqual(run.answer({ id: asked.id + 1, value: "/a" }), { ok: false, problem: "" });
  assert.deepEqual(run.answer({ id: asked.id, value: true }), { ok: false, problem: "" });
  assert.deepEqual(run.answer({ id: asked.id, value: "relative" }), {
    ok: false,
    problem: "absolute",
  });
  assert.deepEqual(run.answer({ id: asked.id, value: "/srv/work" }), { ok: true });
  assert.equal(await workspace, "/srv/work");

  const token = run.ui.secret("Token?");
  const hidden = events.findLast((event) => event.kind === "question");
  assert.ok(hidden?.kind === "question");
  run.answer({ id: hidden.id, value: "tunnel-token-value" });
  assert.equal(await token, "tunnel-token-value");
  assert.deepEqual(events.at(-1), { kind: "answered", id: hidden.id, value: "" });
  assert.ok(!JSON.stringify(events).includes("tunnel-token-value"));

  const access = run.ui.select("How?", [{ value: "local", label: "Local" }]);
  const next = events.findLast((event) => event.kind === "question");
  assert.ok(next?.kind === "question");
  assert.deepEqual(run.answer({ id: next.id, value: "tunnel" }), { ok: false, problem: "" });
  run.cancel();
  await assert.rejects(access, Cancelled);
});

test(
  "a program's output reaches the page line by line without terminal codes",
  { skip: process.platform === "win32" },
  async () => {
    const { events, run } = session();
    const code = await run.ui.attach("sh", [
      "-c",
      "printf '\\033[1mInstalling\\033[0m\\r\\n50%%\\r100%%\\nhttps://example.com/login\\n'; exit 3",
    ]);
    assert.equal(code, 3);
    assert.deepEqual(
      events.filter((event) => event.kind === "output").map((event) => event.text),
      ["Installing", "50%", "100%", "https://example.com/login"],
    );
  },
);
