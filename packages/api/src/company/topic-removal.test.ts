import assert from "node:assert/strict";
import { test } from "node:test";

import { holderOf } from "@novogent/auth/conversations";
import { decision } from "@novogent/db/schema/company";
import { botMail, botMailbox } from "@novogent/db/schema/mail";
import { chatPin } from "@novogent/db/schema/pins";
import { chatSeen } from "@novogent/db/schema/seen";
import { topicIcon, topicOrder } from "@novogent/db/schema/topics";
import { createTestDatabase } from "@novogent/db/testing";
import { ChatBusy, HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { testConversation, testGrant, testPerson } from "../access/access.fixtures";
import { ownDeviceRefusal } from "../access/own-device";
import type { Context } from "../context";
import { appRouter } from "../routers/index";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";

test("whoever holds an empty topic deletes it with what Novogent keeps of it, and nobody else can", async (t) => {
  const store = createTestDatabase();
  t.after(() => store.close());
  const { db } = store;
  const hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  t.after(() => hub.close());
  await bindTestProfiles(db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  const deleted: string[] = [];
  // Nothing was said in it, so it goes for good at once; the others are kept (`trash.test.ts`).
  hub.bot("ada").listTopics = async ({ archived = false } = {}) =>
    archived
      ? []
      : [
          {
            id: "pay",
            title: "Pay",
            preview: null,
            lastReply: null,
            failed: false,
            at: 20,
            startedAt: 10,
            messages: 0,
            running: false,
            pinned: false,
            archived: false,
          },
        ];
  let busy = true;
  hub.bot("ada").deleteTopic = async (topic) => {
    if (busy) throw new ChatBusy(topic);
    deleted.push(topic);
  };
  const as = (session: Context["session"]) => ({
    context: { session, db, trustedOrigins: [], hermes: async () => hub },
  });
  const deniz = as(await testPerson(db, "deniz", { owner: true }));
  const mert = as(await testPerson(db, "mert"));
  for (const id of ["deniz", "mert"]) await testGrant(db, id, ada, "message");
  await testConversation(db, "mert", ada, "pay", false);
  await testConversation(db, "mert", ada, "mert-main", true);
  await db.insert(topicIcon).values({ botId: ada, topic: "pay", icon: "rocket" });
  await db.insert(topicOrder).values({ userId: "mert", botId: ada, topics: ["pay", "other"] });
  for (const topic of ["pay", "other"])
    await db.insert(chatSeen).values({ userId: "mert", chat: `${ada}/${topic}`, seen: -1 });
  for (const [rowId, topic] of [
    [1, "pay"],
    [2, "other"],
  ] as const)
    await db.insert(chatPin).values({ botId: ada, topic, rowId, role: "user", text: "Pay" });
  await db.insert(decision).values({
    id: "asked",
    kind: "escalation",
    actorKind: "bot",
    actorId: ada,
    botId: ada,
    topic: "pay",
    forUser: "mert",
    status: "pending",
  });
  const box = "ada@office.test";
  await db
    .insert(botMailbox)
    .values({ botId: ada, address: box, mailbox: box, receiver: "mx.office.test" });
  for (const [uid, topic] of ["pay", "other"].entries())
    await db.insert(botMail).values({
      id: `m-${uid}`,
      botId: ada,
      uidValidity: 7,
      uid,
      messageId: `<m${uid}@out.test>`,
      thread: [],
      sender: "mert@out.test",
      senderName: "Mert",
      subject: "Salary",
      userId: "mert",
      state: "answered",
      topic,
    });

  const input = { botId: ada, topic: "pay" };
  assert.equal(ownDeviceRefusal(appRouter.topics.remove, input)?.code, "NEEDS_OWN_DEVICE");
  await assert.rejects(call(appRouter.topics.remove, input, deniz), { code: "NOT_FOUND" });
  await assert.rejects(call(appRouter.topics.remove, { ...input, topic: "mert-main" }, mert), {
    code: "NOT_FOUND",
  });
  await assert.rejects(call(appRouter.topics.remove, input, mert), { code: "CHAT_BUSY" });
  assert.equal(await holderOf(db, ada, "pay"), "mert", "a refused delete forgets nothing");

  busy = false;
  assert.equal((await call(appRouter.topics.remove, input, mert)).trash, null);
  assert.deepEqual(deleted, ["pay"]);
  assert.equal(await holderOf(db, ada, "pay"), null);
  assert.equal(await holderOf(db, ada, "mert-main"), "mert");
  assert.deepEqual(await db.select().from(topicIcon), []);
  assert.deepEqual((await db.select().from(topicOrder))[0]?.topics, ["other"]);
  assert.deepEqual(
    (await db.select().from(chatPin)).map(({ topic }) => topic),
    ["other"],
  );
  assert.deepEqual(
    (await db.select().from(chatSeen)).map(({ chat }) => chat),
    [`${ada}/other`],
  );
  assert.equal((await db.select().from(decision))[0]?.topic, null);
  assert.deepEqual(
    (await db.select().from(botMail).orderBy(botMail.id)).map((mail) => [
      mail.messageId,
      mail.subject,
      mail.senderName,
    ]),
    [
      ["<m0@out.test>", "", null],
      ["<m1@out.test>", "Salary", "Mert"],
    ],
  );
});
