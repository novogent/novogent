import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesApiError, HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";

// Who may do what with a Bot's computer, before anything reaches Hermes: setting computers up
// installs programs for the whole server, so it is the superadmin's alone, and a bad page key or a
// missing session never gets as far as a gateway call.

let store: TestDatabase;
let installation: HermesHub;
let botId: string;
let reached = 0;
let owner: Session;
let member: Session;

beforeEach(async () => {
  store = createTestDatabase();
  installation = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, installation, ["default", "ada", "bora"]);
  botId = botIdOf(installation, "ada");
  owner = await testPerson(store.db, "owner", { owner: true, on: [botId] });
  member = await testPerson(store.db, "member", { on: [botId] });
  reached = 0;
});
afterEach(() => store.close());

const person = (superadmin: boolean): Session => (superadmin ? owner : member);

function context(session: Session | null, hub?: HermesHub): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: (target) => {
      reached += 1;
      assert.equal(target, botId);
      return hub ? Promise.resolve(hub) : Promise.reject(new Error("no Hermes in this test"));
    },
  };
}

/**
 * A Hermes whose dashboard keeps one terminal backend per profile, as Hermes 1.0.5 keeps it in each
 * profile's config.yaml, probing Docker as `docker` and SSH as missing its host. It refuses a
 * backend it does not know with its own words, and records which Bots' chats were reattached.
 */
function placesHub(docker: "ready" | "needs_setup") {
  const chosen = new Map([
    ["ada", "local"],
    ["bora", "local"],
  ]);
  const reattached: string[] = [];
  // As Hermes 1.0.7: a screen is tied to the backend it started in, and every `display.*` call is
  // refused while the commands run in another one.
  const screen = { startedIn: null as string | null, started: null as Promise<void> | null };
  const api = {
    request: async (
      method: string,
      path: string,
      options: {
        profile: string;
        body?: { backend: string };
        schema: { parse: (v: unknown) => unknown };
      },
    ) => {
      if (method === "GET" && path === "/api/tools/terminal/backends") {
        const active = chosen.get(options.profile) ?? "local";
        const row = (name: string, status: string, detail: string) => ({
          name,
          label: name,
          description: `Run commands in ${name}.`,
          active: active === name,
          status,
          detail,
        });
        return options.schema.parse({
          active,
          backends: [
            row("local", "ready", ""),
            row("docker", docker, docker === "ready" ? "" : "Docker CLI not found."),
            row(
              "ssh",
              "needs_setup",
              "Set terminal.ssh_host and terminal.ssh_user in config.yaml.",
            ),
          ],
        });
      }
      if (method === "PUT" && path === "/api/tools/terminal/backend" && options.body) {
        const { backend } = options.body;
        if (!["local", "docker", "ssh"].includes(backend)) {
          throw new HermesApiError("refused", 400, {
            detail: `Unknown terminal backend: '${backend}'. Use one of: docker, local, ssh`,
          });
        }
        chosen.set(options.profile, backend);
        return options.schema.parse({ ok: true, backend });
      }
      throw new Error(`no answer for ${method} ${path}`);
    },
  };
  const connect = (profile: string) => ({
    reattach: async () => {
      reattached.push(profile);
    },
    call: async (method: string, _params: unknown, schema: { parse: (v: unknown) => unknown }) => {
      const backend = chosen.get(profile) ?? "local";
      if (screen.startedIn && screen.startedIn !== backend)
        throw Object.assign(new Error("LocalEnvironment cannot exec argv"), { code: 5300 });
      if (method === "display.start") {
        await screen.started;
        screen.startedIn = backend;
      }
      if (method === "display.stop") screen.startedIn = null;
      return schema.parse({
        supported: backend !== "local",
        installed: backend !== "local",
        missing: [],
        running: screen.startedIn !== null,
        geometry: "1440x900",
        placement: backend === "local" ? "gateway" : `terminal:${backend}`,
        lease: { holder: "agent", since: 0, epoch: 0 },
        profile_key: profile,
      });
    },
  });
  Object.assign(installation.api, api);
  for (const profile of chosen.keys()) Object.assign(installation.bot(profile), connect(profile));
  return { hub: installation, chosen, reattached, screen };
}

const code = (error: unknown) => (error instanceof ORPCError ? error.code : String(error));

test("without a session nothing about a computer is answered", async () => {
  await assert.rejects(
    call(appRouter.computer.status, { botId }, { context: context(null) }),
    (error) => code(error) === "UNAUTHORIZED",
  );
  assert.equal(reached, 0);
});

test("a member cannot set computers up or answer the setup's password question", async () => {
  const refused = context(member);
  await assert.rejects(
    call(appRouter.computer.setUp, { botId }, { context: refused }),
    (error) => code(error) === "FORBIDDEN",
  );
  await assert.rejects(
    call(appRouter.computer.answerSetup, { botId, password: null }, { context: refused }),
    (error) => code(error) === "FORBIDDEN",
  );
  assert.equal(reached, 0, "refused before any Hermes call");
});

test("an answer with no setup asking for one is not sent anywhere", async () => {
  const result = await call(
    appRouter.computer.answerSetup,
    { botId, password: "typed-by-the-test" },
    { context: context(person(true), installation) },
  );
  assert.deepEqual(result, { answered: false });
  assert.equal(reached, 2, "the requested Bot was verified before and after the refused answer");
});

test("a page key that is not one is refused before the take over", async () => {
  await assert.rejects(
    call(
      appRouter.computer.takeOver,
      { botId, viewer: "short" },
      { context: context(person(false)) },
    ),
    (error) => code(error) === "BAD_REQUEST",
  );
  assert.equal(reached, 0);
});

test("a Hermes that cannot be reached reads as unavailable, not as a computer that is off", async () => {
  await assert.rejects(
    call(appRouter.computer.status, { botId }, { context: context(person(false)) }),
    (error) => code(error) === "SERVICE_UNAVAILABLE",
  );
  assert.equal(reached, 1);
});

test("the owner moves one Bot's commands to a ready place, and that Bot's chats take it up", async () => {
  const { hub, chosen, reattached } = placesHub("ready");
  const asOwner = { context: context(person(true), hub) };
  const read = await call(appRouter.computer.commandPlaces, { botId }, asOwner);
  assert.deepEqual(
    read.places.map((place) => [place.name, place.active, place.status, place.detail]),
    [
      ["local", true, "ready", null],
      ["docker", false, "ready", null],
      ["ssh", false, "needs-setup", "Set terminal.ssh_host and terminal.ssh_user in config.yaml."],
    ],
  );

  const moved = await call(appRouter.computer.setCommandPlace, { botId, place: "docker" }, asOwner);
  assert.deepEqual(
    moved.places.filter((place) => place.active).map((place) => place.name),
    ["docker"],
  );
  assert.deepEqual(
    [...chosen],
    [
      ["ada", "docker"],
      ["bora", "local"],
    ],
  );
  assert.deepEqual(reattached, ["ada"]);

  await assert.rejects(
    call(appRouter.computer.setCommandPlace, { botId, place: "ssh" }, asOwner),
    (error) => code(error) === "PLACE_NOT_READY",
  );
  await assert.rejects(
    call(appRouter.computer.setCommandPlace, { botId, place: "vercel" }, asOwner),
    (error) =>
      code(error) === "PLACE_REFUSED" &&
      error instanceof ORPCError &&
      /Unknown terminal backend: 'vercel'/.test((error.data as { reason: string }).reason),
  );
  assert.equal(chosen.get("ada"), "docker", "a refused move keeps the earlier place");
  assert.deepEqual(reattached, ["ada"]);
});

test("a Bot moves commands from this machine into a container and never out of one", async () => {
  const { hub, chosen, reattached } = placesHub("ready");
  const move = (place: string, session: Session | null = null) =>
    call(
      appRouter.computer.setCommandPlace,
      { botId, place },
      {
        context: {
          ...context(session, hub),
          ...(session ? {} : { bot: { profile: botId, person: person(true).user } }),
        },
      },
    );
  const own = (error: unknown) =>
    error instanceof ORPCError &&
    error.code === "NEEDS_OWN_DEVICE" &&
    error.message.includes(`/bots/${botId}/computer`);
  await assert.rejects(move("ssh"), own);
  await move("docker");
  assert.equal(chosen.get("ada"), "docker");
  await assert.rejects(move("local"), own);
  assert.equal(chosen.get("ada"), "docker");
  assert.deepEqual(reattached, ["ada"]);
  await move("local", person(true));
  assert.equal(chosen.get("ada"), "local");
});

test("a computer in the place the commands leave is turned off before they move", async () => {
  const { hub, chosen, screen } = placesHub("ready");
  const asOwner = { context: context(person(true), hub) };
  const move = (place: string) =>
    call(appRouter.computer.setCommandPlace, { botId, place }, asOwner);
  const running = async () => {
    const status = await call(appRouter.computer.status, { botId }, asOwner);
    return status.availability === "available" && status.running;
  };
  await move("docker");

  let up = () => {};
  screen.started = new Promise((resolve) => (up = resolve));
  const start = call(appRouter.computer.start, { botId }, asOwner);
  await new Promise((resolve) => setImmediate(resolve));
  await assert.rejects(move("local"), (error) => code(error) === "COMPUTER_STARTING");
  assert.equal(chosen.get("ada"), "docker");
  up();
  await start;
  assert.equal(await running(), true);

  await move("local");
  assert.equal(await running(), false, "the computer still answers after the move");
});

test("a Bot whose computer was left in another place is repaired by moving back there", async () => {
  const { hub, chosen, screen } = placesHub("ready");
  const asOwner = { context: context(person(true), hub) };
  screen.startedIn = "docker";
  await assert.rejects(call(appRouter.computer.status, { botId }, asOwner));

  for (const place of ["docker", "local"])
    await call(appRouter.computer.setCommandPlace, { botId, place }, asOwner);
  const status = await call(appRouter.computer.status, { botId }, asOwner);
  assert.equal(status.availability === "available" && status.running, false);
  assert.equal(chosen.get("ada"), "local");
});

test("a member reads where a Bot runs commands but cannot move it", async () => {
  const { hub, chosen } = placesHub("needs_setup");
  const asMember = { context: context(person(false), hub) };
  const read = await call(appRouter.computer.commandPlaces, { botId }, asMember);
  assert.equal(read.places.find((place) => place.name === "docker")?.status, "needs-setup");
  reached = 0;
  await assert.rejects(
    call(appRouter.computer.setCommandPlace, { botId, place: "local" }, asMember),
    (error) => code(error) === "FORBIDDEN",
  );
  assert.equal(reached, 0, "refused before any Hermes call");
  assert.equal(chosen.get("ada"), "local");
});
