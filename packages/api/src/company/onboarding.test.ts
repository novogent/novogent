import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { createInvitation } from "@novogent/auth/invitations";
import { user } from "@novogent/db/schema/auth";
import { invitation } from "@novogent/db/schema/invitations";
import { onboarding } from "@novogent/db/schema/onboarding";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";
import { eq } from "drizzle-orm";

import { testConversation, testPerson } from "../access/access.fixtures";
import { appRouter } from "../routers";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { onboardingNote } from "./onboarding";
import { firstWorkOf } from "./starters";

// Which turns are told where the owner's setup stands, and how its steps settle, through the setup's
// own procedures. The server runs without Novogent's installer, so of the last step only the phone
// is open.

let store: TestDatabase;
let hub: HermesHub;
let bots: string[];
let main: string;
let ada: string;
let owner: Session;

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  bots = ["default"];
  await bindTestProfiles(store.db, hub, bots);
  main = botIdOf(hub, "default");
  owner = await testPerson(store.db, "olga", { owner: true, on: [main] });
  await testConversation(store.db, "olga", main, "own", true);
});
afterEach(async () => {
  await hub.close();
  store.close();
});

const server = () => ({ db: store.db, hermes: async () => hub, trustedOrigins: [] });
const as = (session: Session) => ({ context: { ...server(), session } });
const note = async (who: Session, bot = main, session = "own") =>
  (await onboardingNote(server(), bot, session, who.user)).text;

test("the main Bot is told the next step in the owner's own conversation until each one is settled", async () => {
  assert.equal(await note(owner), "", "nothing starts by itself on an installation in use");
  await call(appRouter.setup.startOnboarding, { purpose: "study" }, as(owner));
  const first = await note(owner);
  assert.match(first, /Next: a first piece of real work \(`firstWork`\)/);
  assert.match(first, /Offer no settings before they have a result/);
  assert.match(first, /study and research/);
  assert.doesNotMatch(first, /a team and a plan/, "a team is a company's step");

  await call(appRouter.setup.markStep, { step: "firstWork", state: "done" }, as(owner));
  assert.match(
    await note(owner),
    /Behind you: a first piece of real work \(done\)[\s\S]*Next: how you work with them/,
  );
  await call(appRouter.setup.markStep, { step: "preferences", state: "skipped" }, as(owner));
  const quiet = await note(owner);
  assert.match(quiet, /Next: nothing now/, "one Bot and one person share no memory yet");
  assert.match(quiet, /a shared memory \(`memory`\), once a second Bot or a second person/);
  assert.match(quiet, /`safety`\), once the first routine exists/);
  assert.doesNotMatch(quiet, /a week old/);

  await testPerson(store.db, "mert", { on: [main] });
  const closedAt = (at: Date | null) =>
    store.db.update(user).set({ closedAt: at }).where(eq(user.id, "mert"));
  await closedAt(new Date());
  assert.match(await note(owner), /Next: nothing now/, "a closed account is nobody working here");
  await closedAt(null);
  assert.match(
    await note(owner),
    /Next: a shared memory[\s\S]*what it costs[\s\S]*memory\.connect/,
  );
  await call(appRouter.setup.markStep, { step: "memory", state: "skipped" }, as(owner));
  const declined = await note(owner);
  assert.match(declined, /a shared memory \(skipped\)[\s\S]*Next: nothing now/);
  await store.db.update(onboarding).set({ startedAt: new Date(Date.now() - 8 * 86_400_000) });
  assert.match(await note(owner), /a week old[\s\S]*Settings, Setup lists them/);
  const last = await call(
    appRouter.setup.markStep,
    { step: "safety", state: "skipped" },
    as(owner),
  );
  assert.equal(last?.status, "done");
  assert.equal(await note(owner), "");

  const again = await call(appRouter.setup.startOnboarding, {}, as(owner));
  assert.deepEqual(again, {
    botId: main,
    purpose: "study",
    status: "running",
    steps: [
      { id: "firstWork", state: "done" },
      { id: "preferences", state: "open" },
      { id: "memory", state: "open" },
      { id: "safety", state: "open" },
    ],
  });
  await call(appRouter.setup.closeOnboarding, undefined, as(owner));
  assert.equal(await note(owner), "");
});

test("the main Bot's chat offers ways to start until the first piece of work is settled", async () => {
  assert.equal(await firstWorkOf(server(), main), null, "no setup runs");
  await call(appRouter.setup.startOnboarding, { purpose: "freelance" }, as(owner));
  assert.deepEqual(await firstWorkOf(server(), main), { purpose: "freelance", reads: null });
  assert.equal(await firstWorkOf(server(), "another-bot"), null);
  await call(appRouter.setup.markStep, { step: "firstWork", state: "done" }, as(owner));
  assert.equal(await firstWorkOf(server(), main), null);
});

test("nobody but the owner hears of the setup, and no other Bot does", async () => {
  const member = await testPerson(store.db, "mert", { on: [main] });
  await testConversation(store.db, "mert", main, "mert-chat", true);
  await call(appRouter.setup.startOnboarding, { purpose: "company" }, as(owner));
  assert.equal(await note(member, main, "mert-chat"), "");
  assert.equal(await note(owner, "another-bot"), "");
  assert.equal((await onboardingNote(server(), main, "own", null)).text, "");
  await assert.rejects(call(appRouter.setup.closeOnboarding, undefined, as(member)));
});

test("a company's team step is done once another Bot works beside the main one", async () => {
  await call(appRouter.setup.startOnboarding, { purpose: "company" }, as(owner));
  const team = async () =>
    (await call(appRouter.setup.onboarding, undefined, as(owner)))?.steps.find(
      ({ id }) => id === "team",
    )?.state;
  assert.equal(await team(), "open");
  bots.push("ada");
  await bindTestProfiles(store.db, hub, bots);
  assert.equal(await team(), "done");
});

test("a person who came with an invitation is introduced once, by the Bot it opens first", async () => {
  bots.push("ada");
  await bindTestProfiles(store.db, hub, bots);
  ada = botIdOf(hub, "ada");
  const member = await testPerson(store.db, "mert", { on: [main, ada] });
  for (const [bot, session] of [
    [main, "with-main"],
    [ada, "with-ada"],
  ] as const)
    await testConversation(store.db, "mert", bot, session, true);
  assert.equal(await note(member, ada, "with-ada"), "", "an account of before has none");
  const {
    invitation: { id },
  } = await createInvitation(store.db, { createdBy: "olga" });
  await store.db
    .update(invitation)
    .set({ usedBy: "mert", usedAt: new Date(), primaryBot: ada, introduction: "open" })
    .where(eq(invitation.id, id));
  assert.match(await note(member, ada, "with-ada"), /# "mert" is new here/);
  assert.equal(await note(member, main, "with-main"), "");
  await call(appRouter.setup.finishIntroduction, undefined, as(member));
  assert.equal(await note(member, ada, "with-ada"), "");
});
