import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

import {
  developmentHome,
  requireContractModel,
  type DevelopmentHome,
} from "@novogent/scripts/src/dev-hermes.mjs";
import {
  folder,
  groups,
  HermesHub,
  hermesSettings,
  NoSuchBot,
  novogentPlugin,
  plugins,
} from "../src/index";
import { installIdSchema } from "../src/schemas";

const first = developmentHome();
const second = developmentHome("second");
assert.equal(first.port, 5734);
assert.equal(second.port, first.port);
await requireContractModel(first.port);

const open = (fixture: DevelopmentHome) =>
  HermesHub.fromEnv(
    { HERMES_HOME: fixture.home, HERMES_GATEWAY_LOCK_DIR: fixture.locks },
    { client: { name: "novogent-contract", version: "0.0.1" }, cwd: fixture.outside },
  );

const file = `contract-${randomUUID()}.txt`;

async function verify(hub: HermesHub, fixture: DevelopmentHome, marker: string) {
  assert.equal(hub.install.version, hermesSettings.RULES_REVIEWED_AT);
  const local = await hub.discover();
  for (const name of ["default", "ada", "bora"]) {
    assert.ok(
      local.profiles.some(({ profile }) => profile.name === name),
      `missing ${name}`,
    );
  }
  const status = await hub.api.request("GET", "/api/status", {
    schema: z.object({ hermes_home: z.string(), version: z.string(), install_id: installIdSchema }),
  });
  assert.equal(status.hermes_home, fixture.home);
  assert.ok(status.install_id === local.identity, "HTTP and gateway disagree about the home");
  assert.equal(status.version, hub.install.version);
  const health = await novogentPlugin.readHealth(hub.api);
  const offered = await novogentPlugin.readCapabilities(hub.api);
  assert.ok(health && offered && health.version === offered.version);
  const rooms = await groups.roomCapabilities(hub);
  const installed = await plugins.listBotPlugins(hub, "ada");
  assert.ok(!installed.some((plugin) => plugin.name === "novogent"));
  assert.equal((await folder.readText(hub.api, file)).text, marker);
  console.log(
    `${marker}: Hermes ${status.version}, plugin ${health.version}, room driver ${rooms.driver}`,
  );
  return local.identity;
}

async function turn(hub: HermesHub, marker: string, onStart?: () => void) {
  const bot = hub.bot("ada");
  const chat = await bot.openBotChat();
  const reply = Promise.withResolvers<string>();
  const unsubscribe = bot.subscribe((event) => {
    if (event.type === "turn.complete") {
      if (event.status === "complete") reply.resolve(event.text ?? "");
      else reply.reject(new Error("Fake turn failed"));
    }
  });
  const timer = setTimeout(() => reply.reject(new Error("Fake turn timed out")), 90_000);
  try {
    await bot.send(marker);
    onStart?.();
    const text = await reply.promise;
    assert.ok(text.includes(`Fake reply: ${marker}`), `unexpected reply: ${text.slice(0, 300)}`);
    return chat.storedSessionId;
  } finally {
    clearTimeout(timer);
    unsubscribe();
  }
}

async function checkHistory(hub: HermesHub, own: string, other: string) {
  const { rows } = await hub.bot("ada").history({ limit: 30 });
  assert.ok(
    rows.some((row) => row.text === own),
    "missing own turn",
  );
  assert.ok(!rows.some((row) => row.text === other), "foreign turn entered history");
}

const a = await open(first);
const b = await open(second);
const created: string[] = [];
try {
  for (const [path, marker] of [
    [first.outside, "primary"],
    [second.outside, "second"],
  ] as const) {
    const target = join(path, file);
    await writeFile(target, marker, { flag: "wx" });
    created.push(target);
  }
  const [left, right] = await Promise.all([
    verify(a, first, "primary"),
    verify(b, second, "second"),
  ]);
  assert.ok(left !== right, "The two gateways share an installation identity");
  const one = `primary ${randomUUID()}`;
  const two = `second ${randomUUID()}`;
  const before = await turn(b, two);
  await turn(a, one, () => b.bot("ada").close());
  const reopened = await b.bot("ada").openBotChat();
  assert.ok(before && before === reopened.storedSessionId, "Reopening changed Bot Chat");
  await Promise.all([checkHistory(a, one, two), checkHistory(b, two, one)]);
  const previous = b.bot("ada");
  b.retire("ada");
  await assert.rejects(previous.openBotChat(), NoSuchBot);
  assert.notEqual(b.bot("ada"), previous);
  assert.ok((await b.bot("ada").openBotChat()).storedSessionId === before);
  console.log(
    "two homes: distinct gateways, CLI, plugin, files, replies and histories after reconnect",
  );
} finally {
  await Promise.all([a.close(), b.close()]);
  await Promise.all(created.map((path) => unlink(path)));
}
