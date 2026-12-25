import assert from "node:assert/strict";
import { test } from "node:test";

import { botMail, botMailbox } from "@novogent/db/schema/mail";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { appRouter } from "./index";

test("a mail in a person's name names only a Bot they can see", async (t) => {
  const { db, close } = createTestDatabase();
  const hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  t.after(async () => {
    await hub.close();
    close();
  });
  await bindTestProfiles(db, hub, ["default", "ada", "bora"]);
  const [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  const session = await testPerson(db, "deniz", { on: [ada] });
  for (const [uid, botId] of [ada, bora].entries()) {
    const address = `bot${uid}@office.test`;
    await db
      .insert(botMailbox)
      .values({ botId, address, mailbox: address, receiver: "mx.office.test" });
    await db.insert(botMail).values({
      id: `m-${uid}`,
      botId,
      uidValidity: 7,
      uid,
      thread: [],
      sender: "deniz@out.test",
      subject: "Offer",
      userId: "deniz",
      state: "kept",
      reason: "unproven",
    });
  }
  const notices = await call(appRouter.mail.notices, undefined, {
    context: { session, db, trustedOrigins: [], hermes: async () => hub },
  });
  assert.deepEqual(
    notices.map(({ botId }) => botId),
    [ada],
  );
});
