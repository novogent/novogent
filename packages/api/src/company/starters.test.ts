import assert from "node:assert/strict";
import { test } from "node:test";

import type { HermesProfile } from "@novogent/hermes";

import { connected, startersOf } from "./starters";

const bot = (novogent: Record<string, unknown>, main = false) => ({
  botId: "bot-1",
  main,
  profile: {
    name: "fin",
    is_default: main,
    model: "novogent-fake-1",
    description: "",
    display_name: "",
    ui_meta: { novogent },
  } satisfies HermesProfile,
});

test("a Bot shows its own starters, else those of its ready-made Bot in the reader's language", () => {
  const own = { label: "Draft an offer", message: "Draft an offer. The client:" };
  const half = { label: "Half", message: " " };
  assert.deepEqual(startersOf({}, bot({ template: "finance", starters: [own, half] }), "en"), [
    own,
  ]);
  const [en, tr] = (["en", "tr"] as const).map((language) =>
    startersOf({}, bot({ template: "finance" }), language),
  );
  assert.equal(en?.length, 3);
  assert.equal(tr?.length, 3);
  assert.notEqual(en?.[0]?.label, tr?.[0]?.label);
  assert.equal(startersOf({}, bot({}, true), "en").length, 3, "the main Bot has those of its role");
});

test("a Bot without any has none of its own, and one whose list was emptied stays empty", () => {
  assert.deepEqual(startersOf({}, bot({}), "en"), []);
  assert.deepEqual(startersOf({}, bot({ template: "gone" }), "en"), []);
  assert.deepEqual(startersOf({}, bot({ template: "finance", starters: [] }), "en"), []);
});

test("a starter that needs mail waits for a mail connection that is on", () => {
  const mail = { name: "google", host: "gmail.example.org", enabled: true };
  assert.equal(connected("mail", [mail]), true);
  assert.equal(connected("mail", [{ ...mail, enabled: false }]), false);
  assert.equal(connected("calendar", [mail]), false);
  assert.equal(connected("google", [mail]), true, "a connection is named by its own name");
});
