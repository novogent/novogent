import assert from "node:assert/strict";
import { test } from "node:test";

import { call } from "@orpc/server";

import { enrollmentFixture } from "../company/enrollment.fixtures";
import { pageChecks } from "../company/page-checks";
import { pageProofs } from "../company/page-proofs";
import { checkReply } from "../company/replies";
import { viewDesk } from "../company/views";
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
  const saved = await call(viewsRouter.save, input, { context: { ...server, session: null, bot } });
  assert.equal(saved.by.id, author.id);
  let id = "";
  const stop = pageProofs.subscribe(owner.user.id, (key) => {
    id = key;
  });
  t.after(stop);
  const report = await checkReply(remote.home.replyFiles(remote.bot), author.id, "Sales", {
    markdown: () => ({
      previews: [],
      html: [],
      pictures: [],
      widgets: [],
      views: [{ name: input.name, data: input.sample, problem: null }],
    }),
    viewNamed: (name) => viewDesk(db).versionAt(name, saved.at),
    draw: async (proof) => {
      const pending = pageProofs.draw(owner.user.id, proof);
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
  assert.equal(pageChecks.take(first.id, view), null);
  assert.match(pageChecks.take(author.id, view) ?? "", /40 px wider/);
});
