import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import type { HermesHub } from "./hub";
import { skillChanges } from "./skills";

// Hermes's skill ledger as its 0.23.6 writer appends it (`tools/skill_ledger.py`, `append_entry`).

const home = await mkdtemp(join(tmpdir(), "novogent-ledger-test-"));
after(() => rm(home, { recursive: true, force: true }));
const hub = { install: { home } } as unknown as HermesHub;

const bora = join(home, "profiles", "bora");
const entry = (
  id: string,
  action: string,
  actor: string,
  skill: string,
  ts: string,
  path = join(bora, "skills", skill, "SKILL.md"),
) => JSON.stringify({ id, ts, actor, action, skill, evidence: {}, before: [], after: [{ path }] });

test("a Bot's skill changes read newest first, with Hermes's restore safety entry left out", async () => {
  const skills = join(bora, "skills");
  await mkdir(skills, { recursive: true });
  await writeFile(
    join(skills, ".curator_ledger.jsonl"),
    [
      entry("a1b2c3d4e5f6", "create", "agent", "cover-check", "2026-12-06T09:00:00.123456+00:00"),
      "not json",
      entry("b1b2c3d4e5f6", "patch", "curator", "cover-check", "2026-12-06T10:00:00+00:00"),
      entry("c1b2c3d4e5f6", "pre-rollback", "user", "cover-check", "2026-12-06T11:00:00+00:00"),
      entry("d1b2c3d4e5f6", "rollback", "user", "cover-check", "2026-12-06T11:00:01+00:00"),
      entry("e1b2c3d4e5f6", "archive", "curator", "old-note", "2026-12-06T12:00:00+00:00"),
      entry(
        "f1b2c3d4e5f6",
        "create",
        "agent",
        "pricing",
        "2026-12-06T13:00:00+00:00",
        join(home, "workspace", "skills", "pricing", "SKILL.md"),
      ),
      "",
    ].join("\n"),
  );
  const changes = await skillChanges(hub, "bora");
  assert.deepEqual(
    changes.map(({ id, actor, kind, skill, undoable }) => [id, actor, kind, skill, undoable]),
    [
      ["f1b2c3d4e5f6", "agent", "created", "pricing", false],
      ["e1b2c3d4e5f6", "curator", "removed", "old-note", true],
      ["d1b2c3d4e5f6", "user", "restored", "cover-check", true],
      ["b1b2c3d4e5f6", "curator", "changed", "cover-check", true],
      ["a1b2c3d4e5f6", "agent", "created", "cover-check", true],
    ],
  );
  assert.equal(changes.at(-1)?.at.toISOString(), "2026-12-06T09:00:00.123Z");
  assert.equal((await skillChanges(hub, "bora", 2)).length, 2);
});

test("a Bot whose Hermes kept no ledger has no changes, and a bad profile name is refused", async () => {
  assert.deepEqual(await skillChanges(hub, "ada"), []);
  await assert.rejects(skillChanges(hub, "../bora"));
});
