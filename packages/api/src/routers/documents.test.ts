import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesApiError, HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
/** The texts Hermes was given to write. */
let written: string[];

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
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

test("a refusal tells a server that writes no Word files from a text that cannot be written", async () => {
  const deniz = as(await testPerson(store.db, "deniz"));
  let available = false;
  Object.assign(hub.api, {
    request: async (method: string) => {
      if (method === "POST") throw new HermesApiError("refused", 422, { detail: "no" });
      return { formats: { docx: { available } } };
    },
  });
  const text = { name: "Report", text: "All good.", format: "docx" as const };
  await assert.rejects(call(appRouter.documents.save, text, deniz), refusedAs("NOT_SET_UP"));
  available = true;
  await assert.rejects(call(appRouter.documents.save, text, deniz), refusedAs("NOT_WRITTEN"));
});

test("nobody reads the working folder's pictures, sets the server up or switches a Bot's check without the right", async () => {
  const { documents } = appRouter;
  const deniz = as(await testPerson(store.db, "deniz"));
  const text = { name: "Report", text: "![A](a.png)", format: "docx" as const };
  await assert.rejects(
    call(documents.save, { ...text, path: "reports/week.md" }, deniz),
    refusedAs("FORBIDDEN"),
  );
  await assert.rejects(call(documents.setUp, undefined, deniz), refusedAs("FORBIDDEN"));
  await assert.rejects(call(documents.setLooking, { botId: ada, on: false }, deniz), ORPCError);
  assert.deepEqual(written, []);
});

test("a person has no document of a Bot's turn to look at", async () => {
  const home = await mkdtemp(join(tmpdir(), "novogent-look-"));
  const deniz = as(await testPerson(store.db, "deniz", { on: [ada] }));
  await assert.rejects(
    call(appRouter.documents.look, { path: join(home, "plan.pdf") }, deniz),
    refusedAs("BAD_REQUEST"),
  );
  await rm(home, { recursive: true, force: true });
});
