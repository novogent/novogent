import { match, strictEqual } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { ruleOf } from "../src/hooks/hook-io.mjs";
import { REASON, deferredFix, lastAssistantText } from "../src/hooks/stop-deferred-fix.mjs";

const script = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../src/hooks/stop-deferred-fix.mjs",
);

// A closing reply that found a measured defect and offered it instead of fixing it.
const PAST_REPLY =
  "**Ek gözlem (düzeltmedim):** Bot listesi her açılışta profilleri yeniden okuyor; bu bekleme yaratmıyor, yalnızca istek başına bir fazla Hermes çağrısı. İstersen bunu da düzeltirim.";

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const transcriptWith = (...entries) => {
  const dir = mkdtempSync(join(tmpdir(), "stop-deferred-fix-"));
  dirs.push(dir);
  const path = join(dir, "transcript.jsonl");
  writeFileSync(path, entries.map((entry) => JSON.stringify(entry)).join("\n"));
  return path;
};

const assistant = (text) => ({
  type: "assistant",
  message: { content: [{ type: "text", text }] },
});

const runHook = (payload) =>
  spawnSync(process.execPath, [script], {
    input: JSON.stringify(payload),
    encoding: "utf8",
  });

describe("stop-deferred-fix", () => {
  it("finds the offer in the past reply that deferred a found defect", () => {
    match(deferredFix(PAST_REPLY), /^İstersen bunu da düzelt/u);
  });

  it("finds English offers to fix", () => {
    match(deferredFix("Want me to fix the lookup as well?"), /fix/u);
    match(deferredFix("If you'd like, I can address that next."), /address/u);
    match(deferredFix("If you want, I'll patch the rollup too."), /patch/u);
  });

  it("finds Turkish offers in their polite and conditional forms", () => {
    match(deferredFix("Dilerseniz sayfalama hatasını da onarabilirim."), /onar/u);
    match(deferredFix("istersen bu yarışı da gideririm"), /gider/u);
  });

  it("passes a reply that reports a fix or asks about a reserved action", () => {
    strictEqual(deferredFix("Fixed the lookup and committed it."), null);
    strictEqual(deferredFix("İstersen migration'ı uygularım; bu ayrılmış bir işlem."), null);
    strictEqual(deferredFix("Should I push the branch and open the pull request?"), null);
  });

  it("passes a reply that only quotes offer phrases", () => {
    // A reply that describes this hook names the phrases without offering anything.
    strictEqual(
      deferredFix(
        'If the reply offers to fix something instead of fixing it ("istersen ... düzeltirim", "want me to fix", "if you want, I can address"), it holds the turn once.',
      ),
      null,
    );
    strictEqual(deferredFix("The pattern `want me to fix` is refused."), null);
  });

  it("reads the last assistant text of a transcript", () => {
    const path = transcriptWith(
      assistant("earlier"),
      { type: "user", message: { content: "next" } },
      assistant(PAST_REPLY),
    );
    const text = lastAssistantText(readFileSync(path, "utf8"));
    strictEqual(text, PAST_REPLY);
  });

  it("holds the turn on the past reply and cites the rule", () => {
    const result = runHook({
      transcript_path: transcriptWith(assistant(PAST_REPLY)),
    });
    strictEqual(result.status, 2);
    match(result.stderr, /Keep edits attributable to the request/u);
    strictEqual(ruleOf(REASON), "Keep edits attributable to the request");
  });

  it("lets a turn end once it was already held, and when the reply offers nothing", () => {
    strictEqual(
      runHook({
        stop_hook_active: true,
        transcript_path: transcriptWith(assistant(PAST_REPLY)),
      }).status,
      0,
    );
    strictEqual(runHook({ last_assistant_message: "Fixed and committed." }).status, 0);
  });
});
