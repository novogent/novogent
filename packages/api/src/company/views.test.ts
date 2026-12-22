import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import { jsonSchemaProblem, saveViewInputSchema, viewDataProblem } from "../schemas/views";
import { listAudit, undoChange } from "./audit";
import type { Actor } from "@novogent/db/audit";
import { ViewDesk, ViewNotFound } from "./views";

let store: TestDatabase;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "u1", name: "Deniz", email: "deniz@example.test" });
});
afterEach(() => store.close());

const ada: Actor = { kind: "bot", id: "ada" };
const owner: Actor = { kind: "person", id: "u1" };

const adResults = (title: string) =>
  saveViewInputSchema.parse({
    name: "ad-results",
    title,
    use: "Results of ad campaigns by platform",
    template: "<div id=out></div><script>out.textContent=novogent.data.clicks</script>",
    schema: { type: "object", properties: { clicks: { type: "number" } }, required: ["clicks"] },
    sample: { clicks: 12 },
  });

test("a reply draws with the version of its time, and a removal keeps the replies drawn before it", async () => {
  const now = { at: 1_000_000 };
  const desk = new ViewDesk(store.db, { now: () => now.at });

  await desk.save(ada, adResults("Ad results"));
  now.at += 1000;
  const changed = await desk.save(ada, adResults("Ads by platform"));
  now.at += 1000;
  await desk.remove(owner, "ad-results");

  const first = await desk.versionAt("ad-results", 1_000_500);
  assert.equal(first?.title, "Ad results");
  assert.equal((await desk.versionAt("ad-results", 1_001_500))?.id, changed.version);
  assert.equal(await desk.versionAt("ad-results", now.at + 1), null);
  assert.deepEqual(await desk.list(), []);
  assert.deepEqual(
    (await desk.history("ad-results")).map((version) => version.removed),
    [false, false, true],
  );

  // Undoing the removal brings the second version back for new replies.
  const [removal] = (await listAudit(store.db, { limit: 5, subjects: ["view"] })).entries;
  assert.ok(removal?.subject === "view" && removal.after === null);
  await undoChange(store.db, owner, removal.id);
  const [back] = await desk.list();
  assert.equal(back?.title, "Ads by platform");
  assert.equal(back?.by.kind, "person");
});

test("a schema whose check has no bound is refused, and one beside its limits still checks data", () => {
  const field = (schema: Record<string, unknown>) => ({
    type: "object",
    properties: { rows: schema },
  });
  for (const schema of [
    field({ type: "string", pattern: "^(a+)+$" }),
    field({ type: "object", patternProperties: { "^(a+)+$": {} } }),
    field({ type: "object", propertyNames: { pattern: "^(a+)+$" } }),
    { ...field({ $ref: "#/$defs/row" }), $defs: { row: { pattern: "^(a+)+$" } } },
    // Read beside a reference, from a list where a table belongs, and where nothing refers to it.
    {
      ...field({ $ref: "#/$defs/row", anyOf: [{ type: "string", pattern: "^(a+)+$" }] }),
      $defs: { row: { type: "string" } },
    },
    { type: "object", properties: [{ type: "string", pattern: "^(a+)+$" }] },
    { ...field({ type: "string" }), definitions: { row: { pattern: "^(a+)+$" } } },
  ])
    assert.match(jsonSchemaProblem(schema) ?? "", /no regular expression/);
  assert.match(jsonSchemaProblem(field({ $ref: "#" })) ?? "", /leads back to itself/);
  // The compiler reads a reference to one of the two tables from the other.
  const decoy = {
    $schema: "http://json-schema.org/draft-07/schema#",
    ...field({ $ref: "#/definitions/row" }),
    $defs: { row: { type: "string", pattern: "^(a+)+$" } },
    definitions: { row: { type: "string" } },
  };
  assert.match(jsonSchemaProblem(decoy) ?? "", /definitions in two places/);
  assert.match(jsonSchemaProblem(field({ type: ["object", "object"] })) ?? "", /each type once/);

  // Sixty definitions, each two of the one before it: 2^60 checks of one value.
  const doubled = Object.fromEntries(
    Array.from({ length: 60 }, (_, at) => {
      const before = { $ref: `#/$defs/d${at - 1}` };
      return [`d${at}`, at === 0 ? { type: "string" } : { anyOf: [before, before] }];
    }),
  );
  const started = performance.now();
  assert.ok(jsonSchemaProblem({ ...field({ $ref: "#/$defs/d59" }), $defs: doubled }));
  // The same through lists, whose items meet both what they are and what the list contains.
  const lists = Object.fromEntries(
    Array.from({ length: 60 }, (_, at) => {
      const before = { $ref: `#/$defs/d${at - 1}` };
      return [`d${at}`, at === 0 ? {} : { type: "array", items: before, contains: before }];
    }),
  );
  assert.ok(jsonSchemaProblem({ ...field({ $ref: "#/$defs/d59" }), $defs: lists }));
  // A long text is weighed by its length, and one that fits a reply still passes.
  const texts = (of: object) => field({ type: "string", ...of });
  const alternatives = { anyOf: Array.from({ length: 700 }, () => ({ minLength: 1 })) };
  const long = { rows: "x".repeat(60_000) };
  assert.match(viewDataProblem(texts(alternatives), long) ?? "", /too many values/);
  assert.equal(viewDataProblem(texts({}), long), null);
  const wide = Array.from({ length: 600 }, (_, at) => `f${at}`);
  const rows = field({
    type: "array",
    items: {
      type: "object",
      properties: Object.fromEntries(wide.map((name) => [name, { type: "string" }])),
      required: wide,
    },
  });
  const empty = Array.from({ length: 20_000 }, () => ({}));
  assert.match(viewDataProblem(rows, { rows: empty }) ?? "", /too many values/);
  assert.ok(performance.now() - started < 1000);

  // A field may be called "pattern", and a table that fills a reply is checked.
  const table = field({
    type: "array",
    items: {
      type: "object",
      properties: { pattern: { type: "string" }, sold: { type: "number" } },
    },
  });
  const sold = Array.from({ length: 2000 }, () => ({ pattern: "striped", sold: 3 }));
  assert.equal(viewDataProblem(table, { rows: sold }), null);
  assert.match(viewDataProblem(table, { rows: [{ sold: "3" }] }) ?? "", /^rows\.0\.sold: /);
});

test("a sample that misses the schema is refused, and so is removing a view never registered", async () => {
  const desk = new ViewDesk(store.db);
  const refused = saveViewInputSchema.safeParse({
    ...adResults("Ad results"),
    sample: { clicks: "many" },
  });
  assert.equal(refused.success, false);
  assert.match(refused.error?.issues[0]?.message ?? "", /^clicks: /);
  await assert.rejects(desk.remove(owner, "funnel"), ViewNotFound);
});
