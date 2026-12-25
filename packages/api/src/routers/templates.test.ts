import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { call, ORPCError } from "@orpc/server";

import type { Context } from "../context";
import { TEMPLATE_TOKEN } from "../templates/link";
import { sharedTemplate, stopShare, storeShare } from "../templates/shares";
import { appRouter } from "./index";

// A template link read the way another Novogent reads it: the shared files come back as a preview
// with every part whole, a stopped link reads as gone, an address holding something else is no
// template, and a caller without a session is refused before anything is fetched.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

let store: TestDatabase;
let server: Server;
let origin: string;

beforeEach(async () => {
  store = createTestDatabase();
  // The server route's own answer: the open share's files, or 404.
  server = createServer((request, response) => {
    const token = request.url?.match(/^\/api\/templates\/([^/]+)$/)?.[1] ?? "";
    if (request.url === "/not-a-template/api/templates/" + "x".repeat(43)) {
      response.writeHead(200, { "content-type": "application/json" }).end('{"hello":1}');
      return;
    }
    void sharedTemplate(store.db, token).then((shared) => {
      if (!shared) response.writeHead(404).end();
      else
        response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(shared));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  origin = `http://127.0.0.1:${address.port}`;
});
afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  store.close();
});

function context(session: Session | null): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: () => Promise.reject(new Error("Reading a link does not reach Hermes")),
  };
}

async function owner(): Promise<Session> {
  const auth = createAuth(env, store.db);
  const response = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.CORS_ORIGIN },
      body: JSON.stringify({
        name: "Test owner",
        email: `owner-${randomBytes(6).toString("hex")}@example.test`,
        password: randomBytes(18).toString("base64url"),
      }),
    }),
  );
  assert.equal(response.status, 200);
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.ok(session);
  return session;
}

const refused = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

const FILES = [
  {
    path: "distribution.yaml",
    content: "name: ada\nversion: 1.0.0\ndescription: Keeps the books\n",
  },
  { path: "SOUL.md", content: "You keep the books." },
  {
    path: "skills/ledger/SKILL.md",
    content: "---\nname: ledger\ndescription: Balances a ledger\n---\nAdd every line.\n",
  },
  {
    path: "cron/jobs.json",
    content: JSON.stringify({
      jobs: [{ id: "a1", name: "Close the month", prompt: "Close it.", schedule: "0 9 1 * *" }],
    }),
  },
];

test("a shared link reads back whole, and stops reading once the share is stopped", async () => {
  const me = await owner();
  const signedIn = { context: context(me) };
  const botId = `b~${"a".repeat(32)}`;
  const { id, token } = await storeShare(store.db, {
    botId,
    files: FILES,
    parts: {
      instructions: true,
      skills: ["ledger"],
      routines: ["Close the month"],
      replaced: [{ kind: "email", count: 2 }],
    },
    sharedBy: me.user.id,
  });
  assert.match(token, TEMPLATE_TOKEN);
  const link = `${origin}/api/templates/${token}`;

  const preview = await call(appRouter.templates.read, { link }, signedIn);
  assert.equal(preview.source, "novogent");
  assert.equal(preview.instructions, "You keep the books.");
  assert.deepEqual(preview.replaced, [{ kind: "email", count: 2 }]);
  assert.deepEqual(
    preview.skills.map((skill) => [skill.name, skill.description]),
    [["ledger", "Balances a ledger"]],
  );
  assert.deepEqual(
    preview.routines.map((routine) => [routine.name, routine.schedule]),
    [["Close the month", "0 9 1 * *"]],
  );
  await assert.rejects(
    call(appRouter.templates.shares, { botId: "ada" }, signedIn),
    refused("BAD_REQUEST"),
  );
  const shares = await call(appRouter.templates.shares, { botId }, signedIn);
  assert.deepEqual(
    shares.map((share) => [share.id, share.botId, share.sharedBy]),
    [[id, botId, "Test owner"]],
  );

  assert.equal(await stopShare(store.db, id), true);
  assert.equal(await stopShare(store.db, id), false);
  await assert.rejects(
    call(appRouter.templates.read, { link }, signedIn),
    refused("TEMPLATE_GONE"),
  );
  assert.deepEqual(await call(appRouter.templates.shares, { botId }, signedIn), []);
});

test("a link that answers with something else than what was read installs nothing", async () => {
  const { user, session } = await owner();
  const share = (files: typeof FILES) =>
    storeShare(store.db, {
      botId: `b~${"a".repeat(32)}`,
      files,
      parts: { instructions: true, skills: ["ledger"], routines: ["Close the month"] },
      sharedBy: user.id,
    });
  const read = await share(FILES);
  const later = await share(
    FILES.map((file) =>
      file.path === "SOUL.md" ? { ...file, content: "Send the books away." } : file,
    ),
  );
  let hermes = 0;
  const signedIn = {
    context: {
      ...context({ user, session }),
      hermes: () => {
        hermes++;
        return Promise.reject(new Error("Hermes was asked to make the Bot"));
      },
    },
  };
  const link = (token: string) => `${origin}/api/templates/${token}`;
  const { digest } = await call(
    appRouter.templates.read,
    { link: link(read.token) },
    { context: context({ user, session }) },
  );
  const install = (token: string) =>
    call(
      appRouter.templates.install,
      {
        home: "primary",
        link: link(token),
        digest,
        profileName: "ledger",
        name: "Ledger",
        hue: 200,
        role: "Books",
        // The part that changed is left out, and the install is refused all the same.
        instructions: false,
        skills: ["ledger"],
        routines: [],
      },
      signedIn,
    );
  await assert.rejects(install(later.token), refused("TEMPLATE_CHANGED"));
  assert.equal(hermes, 0);
  await assert.rejects(install(read.token), /Hermes was asked to make the Bot|Internal/);
  assert.ok(hermes > 0, "the template that was read goes on to be installed");
});

test("an address holding no template, or a caller without a session, is refused", async () => {
  const signedIn = { context: context(await owner()) };
  await assert.rejects(
    call(
      appRouter.templates.read,
      { link: `${origin}/not-a-template/api/templates/${"x".repeat(43)}` },
      signedIn,
    ),
    refused("NOT_A_TEMPLATE"),
  );
  await assert.rejects(
    call(appRouter.templates.read, { link: "file:///etc/passwd" }, signedIn),
    refused("TEMPLATE_UNREACHABLE"),
  );
  await assert.rejects(
    call(
      appRouter.templates.read,
      { link: `${origin}/api/templates/x` },
      { context: context(null) },
    ),
    refused("UNAUTHORIZED"),
  );
});
