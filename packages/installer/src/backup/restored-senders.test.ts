import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { closeEndedSenders } from "./restored-senders.ts";

interface Home {
  approved: string[];
  allowed: string;
  webhooks: Record<string, { secret: string; enabled?: boolean }>;
}

function hermes(t: TestContext, { approved, allowed, webhooks }: Home) {
  const home = mkdtempSync(join(tmpdir(), "novogent-senders-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const profile = join(home, "profiles", "bora");
  const pairing = join(profile, "platforms", "pairing");
  mkdirSync(pairing, { recursive: true });
  const people = Object.fromEntries(approved.map((id) => [id, { user_name: id }]));
  writeFileSync(join(pairing, "telegram-approved.json"), JSON.stringify(people));
  writeFileSync(join(pairing, "telegram-pending.json"), '{"CODE": {"user_id": "9"}}');
  writeFileSync(join(profile, ".env"), `MODEL=test\nTELEGRAM_ALLOWED_USERS=${allowed}\n`);
  writeFileSync(join(home, "webhook_subscriptions.json"), JSON.stringify(webhooks));
  const read = (...path: string[]): unknown =>
    JSON.parse(readFileSync(join(home, ...path), "utf8"));
  return {
    home,
    approved: () =>
      Object.keys(read("profiles", "bora", "platforms", "pairing", "telegram-approved.json") ?? {}),
    pending: () => read("profiles", "bora", "platforms", "pairing", "telegram-pending.json"),
    env: () => readFileSync(join(profile, ".env"), "utf8"),
    webhooks: () => read("webhook_subscriptions.json"),
  };
}

const SAVED: Home = {
  approved: ["1", "2"],
  allowed: "1,2",
  webhooks: { orders: { secret: "a" }, leads: { secret: "b" }, renewed: { secret: "c" } },
};

test("a restore keeps the senders and webhooks still let in and closes those that ended", (t) => {
  const staged = hermes(t, SAVED);
  const live = hermes(t, {
    approved: ["1"],
    allowed: "1",
    webhooks: { orders: { secret: "a" }, renewed: { secret: "d" } },
  });
  assert.deepEqual(closeEndedSenders(staged.home, live.home), {
    senders: [{ profile: "bora", platform: "telegram", userId: "2" }],
    settings: [{ profile: "bora", key: "TELEGRAM_ALLOWED_USERS" }],
    webhooks: ["leads", "renewed"],
  });
  assert.deepEqual(staged.approved(), ["1"]);
  assert.deepEqual(staged.pending(), {});
  assert.equal(staged.env(), "MODEL=test\nTELEGRAM_ALLOWED_USERS=1\n");
  assert.deepEqual(staged.webhooks(), {
    orders: { secret: "a" },
    leads: { secret: "b", enabled: false },
    renewed: { secret: "c", enabled: false },
  });
  assert.equal(closeEndedSenders(staged.home, live.home), null);
});

const CONFIG = `# The company's Telegram
model: test
umask: 0600
telegram:
  allow_from: [1122334455667788990, 2] # people
  allow_admin_from: [2]
  allowed_chats: ["-100"]
platforms:
  telegram:
    extra:
      group_allowed_chats: "-100,-200"
      allow_bots: all
  wecom:
    extra:
      groups:
        sales:
          allow_from:
            - ada
`;

test("the lists in a profile's config files close with the rest, and only those that let in", (t) => {
  const staged = hermes(t, SAVED);
  const live = hermes(t, SAVED);
  const file = (home: string, name = "config.yaml") => join(home, "profiles", "bora", name);
  const older = '{"platforms": {"telegram": {"extra": {"allow_from": ["1", "2"]}}}}';
  writeFileSync(file(staged.home), CONFIG);
  writeFileSync(file(staged.home, "gateway.json"), older);
  writeFileSync(
    file(live.home),
    "telegram: {allow_from: [1122334455667788990]}\nplatforms: {telegram: {extra: {group_allowed_chats: [-200]}}}\n",
  );
  writeFileSync(file(live.home, "gateway.json"), older);
  assert.deepEqual(
    closeEndedSenders(staged.home, live.home)?.settings.map(({ key }) => key),
    [
      "telegram.allow_from",
      "telegram.allow_admin_from",
      "platforms.telegram.extra.group_allowed_chats",
      "platforms.telegram.extra.allow_bots",
      "platforms.wecom.extra.groups.sales.allow_from",
    ],
  );
  // An empty list would open one group, or make every sender an admin, so nobody stands in it.
  assert.equal(
    readFileSync(file(staged.home), "utf8").replace(/nobody-[0-9a-f-]{36}/, "nobody-id"),
    CONFIG.replace("[1122334455667788990, 2]", "[ 1122334455667788990 ]")
      .replace('["-100"]', '[ "-100" ]')
      .replace("admin_from: [2]", "admin_from: [ nobody-id ]")
      .replace('"-100,-200"', '"-200"')
      .replace("allow_bots: all", "allow_bots: false")
      .replace("- ada", "- nobody after a restore"),
  );
  closeEndedSenders(staged.home, null);
  assert.match(readFileSync(file(staged.home), "utf8"), / allow_from: \[\] # people\n/);
  assert.deepEqual(JSON.parse(readFileSync(file(staged.home, "gateway.json"), "utf8")), {
    platforms: { telegram: { extra: { allow_from: [] } } },
  });
});

test("where nobody can tell what ended, no outside sender or webhook comes back", (t) => {
  const staged = hermes(t, SAVED);
  closeEndedSenders(staged.home, null);
  assert.deepEqual(staged.approved(), []);
  assert.equal(staged.env(), "MODEL=test\n");
  assert.ok(
    Object.values(staged.webhooks() ?? {}).every((route: { enabled?: boolean }) => !route.enabled),
  );
});
