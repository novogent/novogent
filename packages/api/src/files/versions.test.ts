import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { botReach } from "@novogent/db/schema/access";
import { fileContent, fileVersion, handedFile } from "@novogent/db/schema/file-versions";
import { hermesInstallation, hermesPeer } from "@novogent/db/schema/installations";
import { trash } from "@novogent/db/schema/trash";
import { call } from "@orpc/server";
import { eq } from "drizzle-orm";

import { testConversation, testPerson } from "../access/access.fixtures";
import { ownDeviceRefusal } from "../access/own-device";
import { enrollmentFixture } from "../company/enrollment.fixtures";
import { forgetTopic } from "../company/topic-removal";
import { appRouter } from "../routers";
import type { HistoryItem } from "../schemas/chat";
import { RESTING } from "../schemas/roster";
import { atWork, endedSince, lookAt } from "./follow-versions";
import {
  heldVersions,
  keepHandedOver,
  sweepVersions,
  workName,
  writeVersionSpace,
} from "./versions";

const DAY_MS = 24 * 60 * 60_000;

/** A Bot whose working folder a test writes, and the one conversation of a person with it. */
async function workspace(t: TestContext) {
  const { db, owner, installations, roster } = await enrollmentFixture(t);
  const [bot] = await roster();
  assert.ok(bot);
  const botId = bot.id;
  const folder = await mkdtemp(join(tmpdir(), "novogent-versions-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const hub = await installations.resolve();
  Object.assign(hub.install, { home: folder });
  Object.defineProperty(hub.bot("default"), "workspace", { value: folder });
  const source = { db, installations, hermes: installations.resolve };
  const place = { botId, topic: "ada-chat" };
  const as = (session: typeof owner) => ({
    context: { ...source, session, trustedOrigins: [] },
  });
  /** The Bot writes the file and hands it over in the message `rowId` at `at`. */
  const handOver = async (name: string, text: string, rowId: number, at: number) => {
    const path = join(folder, name);
    await writeFile(path, text);
    await utimes(path, at / 1000, at / 1000);
    const said: HistoryItem = {
      kind: "message",
      id: `row-${rowId}`,
      rowId,
      role: "assistant",
      at: at / 1000,
      text: "Done",
      files: [{ kind: "file", name, path, size: text.length }],
    };
    await keepHandedOver(source, place, [said]);
    return { path, said };
  };
  return { db, owner, source, place, folder, as, handOver };
}

test("a path handed over again keeps both contents, and the first goes back into use with nothing lost", async (t) => {
  const { db, source, place, as, handOver } = await workspace(t);
  const ada = await testPerson(db, "ada", { on: [place.botId] });
  const bora = await testPerson(db, "bora", { on: [place.botId] });
  await testConversation(db, "ada", place.botId, "ada-chat", true);
  const start = Date.now() - 60_000;
  await handOver("offer.md", "first", 1, start);
  const { path, said } = await handOver("offer.md", "second", 2, start + 20_000);
  await keepHandedOver(source, place, [said]);
  await handOver("offer.md", "second", 3, start + 30_000);
  await handOver("offer-v2.md", "other", 4, start + 40_000);

  const held = (await heldVersions(db, place)).get(path);
  assert.ok(held);
  assert.deepEqual([held.count, held.others], [2, 1], "the same content is no new version");
  const { id } = held;
  const read = () => call(appRouter.fileVersions.read, { id }, as(ada));
  const open = async (version: string) =>
    (await call(appRouter.fileVersions.open, { id, version }, as(ada))).text();
  const [second, first] = (await read()).versions;
  assert.ok(second && first);
  assert.equal(await open(first.id), "first");
  assert.equal(await open(second.id), "second");
  assert.deepEqual(
    (await read()).others.map(({ name }) => name),
    ["offer-v2.md"],
  );

  const { before } = await call(appRouter.fileVersions.use, { id, version: first.id }, as(ada));
  assert.equal(await readFile(path, "utf8"), "first");
  assert.equal(before, second.id);
  const [now, ...earlier] = (await read()).versions;
  assert.deepEqual(now?.back, { to: first.at, by: "ada" });
  assert.equal(earlier.length, 2);

  const gone = { code: "NOT_FOUND", message: "No such file." };
  await assert.rejects(call(appRouter.fileVersions.read, { id }, as(bora)), gone);
  await writeFile(path, "somebody else's");
  await assert.rejects(call(appRouter.fileVersions.use, { id, version: second.id }, as(ada)), {
    code: "CHANGED",
  });
  assert.equal(await readFile(path, "utf8"), "somebody else's");
  await db
    .insert(botReach)
    .values({ botId: place.botId, computer: false, accounts: true, files: false });
  await assert.rejects(read(), gone, "the Bot hands no files over here now");
});

test("deleting the record or its topic deletes the copies, and the file is not copied again", async (t) => {
  const { db, source, place, as, handOver } = await workspace(t);
  const ada = await testPerson(db, "ada", { on: [place.botId] });
  await testConversation(db, "ada", place.botId, "ada-chat", true);
  const { path, said } = await handOver("offer.md", "first", 1, Date.now() - 5_000);
  const id = (await heldVersions(db, place)).get(path)?.id;
  assert.ok(id);
  assert.equal(ownDeviceRefusal(appRouter.fileVersions.forget, { id })?.code, "NEEDS_OWN_DEVICE");
  await call(appRouter.fileVersions.forget, { id }, as(ada));
  assert.equal((await db.select().from(fileContent)).length, 0);
  await keepHandedOver(source, place, [said]);
  assert.equal((await db.select().from(fileVersion)).length, 0);
  assert.equal(await readFile(path, "utf8"), "first", "the file stays with its Bot");

  await handOver("plan.md", "plan", 2, Date.now());
  assert.equal((await db.select().from(fileContent)).length, 1);
  await forgetTopic(db, { botId: place.botId, topic: "ada-chat" });
  for (const table of [handedFile, fileVersion, fileContent])
    assert.equal((await db.select().from(table)).length, 0);
});

test("a deleted topic closes its versions until it is restored, and a Bot elsewhere takes none back while its computer is off", async (t) => {
  const { db, place, as, handOver } = await workspace(t);
  const ada = await testPerson(db, "ada", { on: [place.botId] });
  await testConversation(db, "ada", place.botId, "ada-chat", false);
  const start = Date.now() - 60_000;
  await handOver("offer.md", "first", 1, start);
  const { path } = await handOver("offer.md", "second", 2, start + 20_000);
  const id = (await heldVersions(db, place)).get(path)?.id;
  assert.ok(id);
  const read = () => call(appRouter.fileVersions.read, { id }, as(ada));
  const first = (await read()).versions[1];
  assert.ok(first);

  await db.insert(trash).values({ id: "gone", kind: "topic", ...place });
  await assert.rejects(read(), { code: "NOT_FOUND" });
  await assert.rejects(call(appRouter.fileVersions.use, { id, version: first.id }, as(ada)), {
    code: "NOT_FOUND",
  });
  await db.delete(trash);

  const [home] = await db.update(hermesInstallation).set({ primary: false }).returning();
  assert.ok(home);
  await db.insert(hermesPeer).values({
    installationId: home.id,
    label: "Studio",
    address: "studio",
    version: "1",
    admittedAt: new Date(),
    lastSeenAt: new Date(),
  });
  assert.equal((await read()).canUse, false);
  await assert.rejects(call(appRouter.fileVersions.use, { id, version: first.id }, as(ada)), {
    code: "ELSEWHERE",
  });
  assert.equal(await readFile(path, "utf8"), "second");
});

test("a file keeps ten versions for 90 days, and the space lets the oldest go first", async (t) => {
  const { db, owner, place, handOver } = await workspace(t);
  const start = Date.now() - 12 * 60_000;
  for (let turn = 0; turn < 12; turn++)
    await handOver("offer.md", `text ${10 + turn}`, turn + 1, start + turn * 60_000);
  const rows = () => db.select().from(fileVersion).orderBy(fileVersion.at);
  const kept = await rows();
  assert.deepEqual([kept.length, kept[0]?.rowId], [10, 3]);

  // Seven bytes each: three of them fit, the newest among them.
  await writeVersionSpace(db, owner.user.id, 21);
  assert.equal((await rows()).length, 10, "a smaller space waits for the hourly look");
  await sweepVersions(db);
  assert.deepEqual(
    (await rows()).map(({ rowId }) => rowId),
    [10, 11, 12],
  );
  await sweepVersions(db, Date.now() + 91 * DAY_MS);
  assert.equal((await rows()).length, 0);
  assert.equal((await db.select().from(fileContent)).length, 0);
  assert.equal(
    (await db.select().from(handedFile).where(eq(handedFile.botId, place.botId))).length,
    0,
  );
});

test("a file too large to copy is listed without one, and one written since is not copied", async (t) => {
  const { db, source, place, folder } = await workspace(t);
  const at = Date.now() - 60_000;
  const said = (name: string, size: number): HistoryItem => ({
    kind: "message",
    id: name,
    rowId: 1,
    role: "assistant",
    at: at / 1000,
    text: "Done",
    files: [{ kind: "file", name, path: join(folder, name), size }],
  });
  await writeFile(join(folder, "notes.md"), "of a later conversation");
  await keepHandedOver(source, place, [said("notes.md", 23), said("film.mp4", 2 ** 30)]);
  const rows = await db
    .select({ name: handedFile.name, hash: fileVersion.hash, size: fileVersion.size })
    .from(fileVersion)
    .innerJoin(handedFile, eq(handedFile.id, fileVersion.fileId));
  assert.deepEqual(rows, [{ name: "film.mp4", hash: null, size: 2 ** 30 }]);
});

test("takes of one work meet by name and different works do not", () => {
  for (const name of ["Proposal-v2.docx", "proposal (1).docx", "Proposal_final_v3.docx"])
    assert.equal(workName(name), "proposal.docx", name);
  assert.equal(workName("Teklif son.docx"), workName("teklif-taslak.docx"));
  assert.notEqual(workName("proposal.pdf"), workName("proposal.docx"));
  assert.equal(workName("2026-12-25.md"), "2026-12-25.md");
});

test("the conversations at work are the Bot Chat, people's own chats and topics", () => {
  const running = { ...RESTING, running: true };
  const place = { title: null, groupId: null, source: null, waiting: false };
  assert.deepEqual(
    [
      ...atWork({
        live: running,
        people: [
          { session: "ada-chat", live: running, last: null, followed: true },
          { session: "bora-chat", live: RESTING, last: null, followed: true },
        ],
        elsewhere: [
          { kind: "chat", ...place, session: "topic" },
          { kind: "group", ...place },
        ],
      }),
    ],
    ["", "ada-chat", "topic"],
  );
});

test("a reply that ends between two looks, or that another follows at once, is still seen", () => {
  const at = (running: boolean, seq: number) =>
    lookAt({
      live: RESTING,
      people: [
        {
          session: "ada-chat",
          live: { ...RESTING, running, ended: seq ? { status: "complete", seq } : null },
          last: null,
          followed: true,
        },
      ],
      elsewhere: [],
    });
  assert.deepEqual([...endedSince(at(false, 0), at(false, 1))], ["ada-chat"]);
  assert.deepEqual([...endedSince(at(true, 1), at(true, 2))], ["ada-chat"]);
  assert.deepEqual([...endedSince(at(false, 2), at(true, 2))], []);
});
