import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

import { forgetOpenings, takeOpening } from "./opening.ts";

const source = readFileSync(new URL("../../../public/push-worker.js", import.meta.url), "utf8");
const device = "00000000-0000-4000-8000-000000000001";
const bot = "b~" + "1".repeat(32);
const href = `/bots/${bot}?row=27`;
const note = { id: "reply-27", device, href, title: "Reply", body: "Ready" };

/** The real worker with an in-memory browser, no network and no system notifications. */
function browser(t) {
  const stores = new Map();
  const storage = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        async put(key, value) {
          entries.set(key, value);
        },
        async match(key) {
          return entries.get(key)?.clone();
        },
        async delete(key) {
          return entries.delete(key);
        },
      };
    },
    async delete(name) {
      return stores.delete(name);
    },
  };
  Object.defineProperty(globalThis, "caches", { value: storage, configurable: true });
  t.after(() => Reflect.deleteProperty(globalThis, "caches"));
  const shown = [];
  const windows = [];
  const answers = [];
  const session = { device };
  const start = () => {
    const listeners = new Map();
    const origin = "https://company.example";
    runInNewContext(source, {
      Response,
      URL,
      caches: storage,
      self: {
        location: { origin },
        addEventListener(type, receive) {
          listeners.set(type, receive);
        },
        registration: {
          async showNotification(title, options) {
            shown.push({ title, ...options });
          },
        },
        clients: {
          async matchAll() {
            return [];
          },
          async openWindow(path) {
            windows.push(path);
            return null;
          },
        },
      },
      async fetch(url, options) {
        assert.equal(options.credentials, "include");
        const { json } = JSON.parse(options.body);
        if (url === origin + "/rpc/notifications/overview") {
          const known = session.device === json.device;
          return Response.json({ json: { device: { known, enabled: known } } });
        }
        const procedure = url.slice((origin + "/rpc/").length);
        assert.ok(["company/answer", "notifications/setBot"].includes(procedure));
        answers.push(json);
        return Response.json({ json: { ok: true } });
      },
    });
    const dispatch = (type, input) => {
      const promises = [];
      listeners.get(type)({ ...input, waitUntil: (done) => promises.push(done) });
      return Promise.all(promises);
    };
    return {
      activate: () => dispatch("activate"),
      push: (data) => dispatch("push", { data: { json: () => data } }),
      click: (notification, action = "") =>
        dispatch("notificationclick", {
          notification: { ...notification, close() {} },
          action,
        }),
    };
  };
  return { start, session, shown, windows, answers };
}

test("a push survives worker restart once and two waking tabs take its exact row only once", async (t) => {
  const { start, shown, windows } = browser(t);
  const worker = start();
  await Promise.all([worker.push(note), worker.push(note)]);
  const awake = start();
  await awake.push(note);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].title, "Reply");
  await awake.click(shown[0]);
  assert.deepEqual(windows, ["/"]);
  const registered = async (id) => id === device;
  const taps = await Promise.all([takeOpening(registered), takeOpening(registered)]);
  assert.deepEqual(taps.sort(), [href, null]);
});

test("stale sign-ins cannot show previews, redirect, or answer for a different company", async (t) => {
  const { start, session, shown, windows, answers } = browser(t);
  const worker = start();
  const decision = {
    ...note,
    id: "ask",
    decision: "choice-1",
    href: "/company/decisions/choice-1",
    actions: [{ action: "2", title: "Later" }],
  };
  await worker.push(decision);
  await worker.click(shown[0], "2");
  assert.deepEqual(answers, [
    { id: "choice-1", choice: "2", via: "notification", notificationDevice: device },
  ]);
  await worker.click(shown[0]);
  session.device = "00000000-0000-4000-8000-000000000002";
  assert.equal(await takeOpening(async (id) => id === session.device), null);
  await worker.click(shown[0], "2");
  await worker.click(shown[0]);
  await worker.push(note);
  await worker.push({ ...note, device: undefined });
  assert.equal(answers.length, 1);
  assert.deepEqual(windows, ["/"]);
  assert.equal(shown.length, 1);
});

test("a missed call's note denies the claim for its Bot without opening the app", async (t) => {
  const { start, shown, windows, answers } = browser(t);
  const worker = start();
  const actions = [{ action: "notAsked", title: "I didn't ask" }];
  await worker.push({ ...note, id: "call", href: `/bots/${bot}`, call: bot, actions });
  assert.equal(shown[0].requireInteraction, false);
  await worker.click(shown[0], "other");
  assert.deepEqual(answers, []);
  await worker.click(shown[0], "notAsked");
  assert.deepEqual(answers, [{ botId: bot, callsWhenAsked: false }]);
  assert.deepEqual(windows, []);
});

test("activation and sign-out discard unbound or pending taps", async (t) => {
  const { start, shown } = browser(t);
  const old = await caches.open("novogent-opening");
  await old.put("/novogent-opening", Response.json({ id: "old", href, at: Date.now() }));
  const worker = start();
  await worker.activate();
  assert.equal(await (await caches.open("novogent-opening")).match("/novogent-opening"), undefined);
  await worker.push(note);
  await worker.click(shown[0]);
  await forgetOpenings();
  assert.equal(await takeOpening(async () => true), null);
});

test("a tap opens only for the device it was sent to", async (t) => {
  browser(t);
  const open = (request) =>
    takeOpening(async (id) => id === device, { ...note, at: Date.now(), ...request });
  assert.equal(await open({}), href);
  assert.equal(await open({ device: undefined }), null);
  assert.equal(await open({ device: "00000000-0000-4000-8000-000000000002" }), null);
});
