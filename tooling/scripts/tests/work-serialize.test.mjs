import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDocument } from "yaml";
import { serializeRecord } from "../src/work-schema.mjs";

const metadata = { id: "task-1", status: "draft" };

test("serializeRecord separates front matter from the body with one blank line", () => {
  for (const body of ["# Title\n", "\n# Title\n", "\n\n# Title\n"]) {
    assert.equal(
      serializeRecord(metadata, body),
      "---\nid: task-1\nstatus: draft\n---\n\n# Title\n",
    );
  }
});

test("serializeRecord keeps the blank line when rewriting a parsed document", () => {
  const document = parseDocument("id: task-1\nstatus: draft\n");
  const source = serializeRecord({ id: "task-1", status: "ready" }, "# Title\n", document);
  assert.equal(source, "---\nid: task-1\nstatus: ready\n---\n\n# Title\n");
  assert.equal(serializeRecord({ id: "task-1", status: "ready" }, "\n# Title\n", document), source);
});
