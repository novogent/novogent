import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesApiError, type HermesHub } from "@novogent/hermes";

import { testAccess } from "../access/access.fixtures";
import { serveFolderArchive } from "./archive";

const access = testAccess([], true);

/** A hub whose Hermes answers each archive with `answer` and records what it was asked. */
function hubAnswering(answer: () => Response | Promise<Response>) {
  const asked: unknown[] = [];
  const hub = {
    api: {
      fetch: async (_method: string, _path: string, init: { body: string }) => {
        asked.push(JSON.parse(init.body));
        return answer();
      },
    },
  } as unknown as HermesHub;
  return { asked, hermes: async () => hub };
}

const ask = (paths: unknown) =>
  new Request("http://server/files/raw/archive", {
    method: "POST",
    body: JSON.stringify({ paths }),
  });

test("whoever browses the folder gets the picked entries as one zip", async () => {
  const { asked, hermes } = hubAnswering(() => new Response("PK"));
  const answer = await serveFolderArchive(ask(["Faturalar"]), { access, hermes });
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get("content-type"), "application/zip");
  assert.equal(await answer.text(), "PK");
  assert.deepEqual(asked, [{ paths: ["Faturalar"] }]);
});

test("anyone else, a path outside and a folder too large get no zip", async () => {
  const { asked, hermes } = hubAnswering(() => new Response("PK"));
  assert.equal((await serveFolderArchive(ask(["a"]), { access: null, hermes })).status, 401);
  const member = await serveFolderArchive(ask(["a"]), { access: testAccess(), hermes });
  assert.equal(member.status, 404);
  assert.equal((await serveFolderArchive(ask(["../a"]), { access, hermes })).status, 400);
  assert.deepEqual(asked, [], "nothing reached Hermes");
  const large = hubAnswering(() => Promise.reject(new HermesApiError("answered 413", 413)));
  const refused = await serveFolderArchive(ask(["a"]), { access, hermes: large.hermes });
  assert.equal(refused.status, 413);
});
