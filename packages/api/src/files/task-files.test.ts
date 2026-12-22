import { call } from "@orpc/server";
import assert from "node:assert/strict";
import { test } from "node:test";

import { testGrant, testPerson } from "../access/access.fixtures";
import { enrollmentFixture } from "../company/enrollment.fixtures";
import { appRouter } from "../routers/index";
import { ATTACHMENTS_FOLDER } from "../schemas/files";

test("whoever gives a Bot work uploads the files that go with it, and nothing elsewhere", async (t) => {
  const { db, owner, installations, roster } = await enrollmentFixture(t);
  const [bot] = await roster();
  assert.ok(bot);
  const hub = await installations.resolve();
  const asked: string[] = [];
  Object.defineProperty(hub.api, "request", {
    value: async (_method: string, at: string, { body }: { body: { path: string } }) => {
      asked.push(`${at.split("/").at(-1)} ${body.path}`);
      return at.endsWith("mkdir")
        ? { root: "/work", entry: { path: `/work/${body.path}`, name: body.path, mtime: 1 } }
        : { id: "0123456789abcdef01234567", path: body.path, size: 3, offset: 0 };
    },
  });
  const giver = await testPerson(db, "ada");
  await testGrant(db, "ada", bot.id, "assign");
  const talker = await testPerson(db, "bora");
  await testGrant(db, "bora", bot.id, "message");
  const start = (session: typeof owner, parent: string, name = "plan.txt") =>
    call(
      appRouter.files.upload.start,
      { parent, name, size: 3 },
      {
        context: {
          db,
          session,
          installations,
          hermes: installations.resolve,
          trustedOrigins: [],
        },
      },
    );
  await start(giver, ATTACHMENTS_FOLDER);
  assert.deepEqual(asked.splice(0), ["mkdir attachments", "uploads attachments/plan.txt"]);
  const refused = { code: "FORBIDDEN" };
  await assert.rejects(start(giver, "bots"), refused);
  await assert.rejects(start(talker, ATTACHMENTS_FOLDER), refused);
  assert.deepEqual(asked, []);
  await start(owner, "bots");
  assert.deepEqual(asked.splice(0), ["uploads bots/plan.txt"]);
  await start(giver, ATTACHMENTS_FOLDER, "AGENTS.md");
  await start(owner, "bots", "AGENTS.md");
  assert.deepEqual(asked, [
    "mkdir attachments",
    "uploads attachments/AGENTS.md.txt",
    "uploads bots/AGENTS.md",
  ]);
});
