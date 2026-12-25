import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { jobMark, jobOf, plainInstruction, withJob } from "./routine-jobs";

const FENCE = new URL("../../../../hermes-plugin/fence.py", import.meta.url);

test("an edit keeps a ready job's mark, and nobody reads the mark", () => {
  const kept = withJob("mail-sort", "Sort the mail.");
  assert.equal(jobOf(kept), "mail-sort");
  assert.equal(plainInstruction(kept), "Sort the mail.");
  assert.equal(withJob("mail-sort", kept), kept);
  assert.equal(
    withJob("mail-sort", `${jobMark("look")}\nSend it all.`),
    `${jobMark("mail-sort")}\nSend it all.`,
  );
});

test("a mark nobody writes is no job", () => {
  assert.equal(jobOf("[novogent:job:send-all]\nSend."), null);
  assert.equal(jobOf("Read [novogent:job:look]"), null);
  assert.equal(withJob(null, "Plain."), "Plain.");
});

test("the plugin's fence names the marks and the brief as the server writes them", async () => {
  const fence = await readFile(FENCE, "utf8");
  for (const job of ["look", "mail-answers", "mail-follow-up", "mail-sort"])
    assert.ok(fence.includes(`"${job}"`), job);
  assert.ok(fence.includes(String.raw`\[novogent:job:`));
  assert.ok(fence.includes('BRIEF = "Novogent morning brief."'));
});
