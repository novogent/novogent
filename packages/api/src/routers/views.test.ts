import assert from "node:assert/strict";
import { test } from "node:test";

import type { Session } from "@novogent/auth";
import { user } from "@novogent/db/schema/auth";
import { createTestDatabase } from "@novogent/db/testing";
import { call } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { enrollmentFixture } from "../company/enrollment.fixtures";
import { pageChecks } from "../company/page-checks";
import { pageProofs } from "../company/page-proofs";
import { checkReply } from "../company/replies";
import { viewDesk } from "../company/views";
import type { PageFindings } from "../schemas/pages";
import { pagesRouter } from "./pages";
import { viewsRouter } from "./views";

test("a companion's view and pending proof survive disconnection without reaching its namesake", async (t) => {
  const { db, owner, installations, connect, roster } = await enrollmentFixture(t);
  const home = await installations.attachRemote(connect());
  const [first, author] = await roster();
  assert.ok(first && author && first.id !== author.id);
  assert.equal(first.profileName, author.profileName);
  const remote = await installations.remoteBinding(author.id);
  assert.ok(remote);
  const server = { db, installations, hermes: installations.resolve, trustedOrigins: [] };
  const reader = { context: { ...server, session: owner } };
  const bot = { profile: author.id, person: owner.user };
  const input = {
    name: "weekly-sales",
    title: "Sales",
    use: "Show weekly sales",
    schema: { type: "object" },
    sample: { sales: 3 },
    template: '<main class="p-4"></main>',
  };
  // An owner's turn on another computer is not the owner, so the view stands as registered before.
  await assert.rejects(
    call(viewsRouter.save, input, { context: { ...server, session: null, bot } }),
    { code: "FORBIDDEN" },
  );
  const saved = await viewDesk(db).save({ kind: "bot", id: author.id }, input);
  assert.equal(saved.by.id, author.id);
  let id = "";
  const stop = pageProofs(db).subscribe(owner.user.id, (key) => {
    id = key;
  });
  t.after(stop);
  const report = await checkReply(remote.home.replyFiles(remote.bot), author.id, "Sales", {
    db,
    markdown: () => ({
      previews: [],
      html: [],
      pictures: [],
      widgets: [],
      views: [{ name: input.name, data: input.sample, problem: null }],
    }),
    viewNamed: (name) => viewDesk(db).versionAt(name, saved.at),
    draw: async (proof) => {
      const pending = pageProofs(db).draw(owner.user.id, proof);
      await installations.disconnect(home);
      const page = await call(pagesRouter.proof, { id }, reader);
      assert.equal(page?.page, input.template);
      assert.deepEqual(page?.data, input.sample);
      assert.equal(await call(pagesRouter.proof, { id }, reader), null);
      await call(
        pagesRouter.proved,
        { id, findings: [{ scheme: "light", width: 343, problems: [] }] },
        reader,
      );
      return pending;
    },
  });
  assert.match(report.pages ?? "", /Drawn .*view weekly-sales/);
  assert.deepEqual(await call(viewsRouter.list, undefined, reader), [saved]);
  const drawn = await call(viewsRouter.drawn, { id: saved.version }, reader);
  assert.equal(drawn.template, input.template);
  await call(
    pagesRouter.drawn,
    {
      botId: author.id,
      page: { kind: "view", version: saved.version },
      findings: { width: 343, scheme: "dark", problems: [{ kind: "overflow", by: 40 }] },
    },
    reader,
  );
  const view = { kind: "view", id: saved.version } as const;
  assert.equal(pageChecks(db).take(first.id, view), null);
  assert.match(pageChecks(db).take(author.id, view) ?? "", /40 px wider/);
});

test("only an owner saves and removes a view, themselves or through a Bot they asked", async (t) => {
  const { db, owner, installations, roster } = await enrollmentFixture(t);
  const [bot] = await roster();
  assert.ok(bot);
  const mert = await testPerson(db, "mert", { on: [bot.id] });
  const server = { db, installations, hermes: installations.resolve, trustedOrigins: [] };
  const through = (asker: Session) => ({
    context: { ...server, session: null, bot: { profile: bot.id, person: asker.user } },
  });
  const input = {
    name: "weekly-sales",
    title: "Sales",
    use: "Show weekly sales",
    schema: { type: "object" },
    sample: { sales: 3 },
    template: "<main></main>",
  };
  const saved = await call(viewsRouter.save, input, through(owner));
  assert.equal(saved.by.id, bot.id);
  for (const caller of [{ context: { ...server, session: mert } }, through(mert)]) {
    await assert.rejects(call(viewsRouter.save, { ...input, title: "Mine" }, caller), {
      code: "FORBIDDEN",
    });
    await assert.rejects(call(viewsRouter.remove, { name: input.name }, caller), {
      code: "FORBIDDEN",
    });
    assert.deepEqual(await call(viewsRouter.list, undefined, caller), [saved]);
  }
  assert.deepEqual(
    await call(
      viewsRouter.remove,
      { name: input.name },
      { context: { ...server, session: owner } },
    ),
    [],
  );
});

test("matching person and Bot IDs cannot share a pending page or feedback across companies", async (t) => {
  const { db, owner, installations, roster } = await enrollmentFixture(t);
  const [bot] = await roster();
  assert.ok(bot);
  const other = createTestDatabase();
  t.after(() => other.close());
  await other.db.insert(user).values(owner.user);
  const context = { db, session: owner, hermes: installations.resolve, trustedOrigins: [] };
  const outsider = { context: { ...context, db: other.db } };
  const person = owner.user.id;
  let id = "";
  const stop = pageProofs(db).subscribe(person, (key) => {
    id = key;
  });
  t.after(stop);
  t.after(pageProofs(other.db).subscribe(person, () => assert.fail("Foreign proof announced")));
  const proof = { page: "<main>Sales</main>", css: "", data: null, offline: true };
  const pending = pageProofs(db).draw(person, proof);
  assert.equal(await call(pagesRouter.proof, { id }, outsider), null);
  assert.deepEqual(await call(pagesRouter.proof, { id }, { context }), proof);
  await call(pagesRouter.proved, { id, findings: [] }, outsider);
  const findings: PageFindings = {
    width: 343,
    scheme: "dark",
    problems: [{ kind: "overflow", by: 40 }],
  };
  await call(pagesRouter.proved, { id, findings: [findings] }, { context });
  assert.deepEqual(await pending, [findings]);
  const page = { kind: "view", version: "weekly" } as const;
  await call(pagesRouter.drawn, { botId: bot.id, page, findings }, { context });
  const view = { kind: page.kind, id: page.version };
  assert.equal(pageChecks(other.db).take(bot.id, view), null);
  assert.match(pageChecks(db).take(bot.id, view) ?? "", /40 px wider/);
});
