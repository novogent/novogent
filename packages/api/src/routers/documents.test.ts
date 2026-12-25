import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";

let store: TestDatabase;
let hub: HermesHub;
/** The texts Hermes was given to write. */
let written: string[];

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  written = [];
  Object.assign(hub.api, {
    request: async (_method: string, path: string, options: { body?: Record<string, string> }) => {
      assert.equal(path, "/api/fs/export-report");
      const { path: report = "", content = "" } = options.body ?? {};
      written.push(content);
      const folder = await mkdtemp(join(dirname(report), "report-export-"));
      await writeFile(join(folder, "report.docx"), "a Word file");
      return {
        ok: true,
        out_dir: folder,
        outputs: { docx: { path: "report.docx", verified: true } },
      };
    },
  });
});
afterEach(() => store.close());

const as = (session: Context["session"]) => ({
  context: {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: async () => hub,
  } satisfies Context,
});

const refusedAs = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

test("a person saves a text they read as a Word file named after it", async () => {
  const deniz = as(await testPerson(store.db, "deniz"));
  const { file, leftOut } = await call(
    appRouter.documents.save,
    { name: "Sales: week 3", text: "All *good*.\n\n![Chart](chart.png)", format: "docx" },
    deniz,
  );
  assert.equal(file instanceof File && file.name, "Sales week 3.docx");
  assert.equal(await file.text(), "a Word file");
  assert.deepEqual(written, ["# Sales: week 3\n\nAll *good*.\n\nChart\n"]);
  assert.deepEqual(leftOut, { pictures: 1, drawings: 0 });
});

test("nobody reads the working folder's pictures or sets the server up without the right", async () => {
  const { documents } = appRouter;
  const deniz = as(await testPerson(store.db, "deniz"));
  const text = { name: "Report", text: "![A](a.png)", format: "docx" as const };
  await assert.rejects(
    call(documents.save, { ...text, path: "reports/week.md" }, deniz),
    refusedAs("FORBIDDEN"),
  );
  await assert.rejects(call(documents.setUp, undefined, deniz), refusedAs("FORBIDDEN"));
  assert.deepEqual(written, []);
});
