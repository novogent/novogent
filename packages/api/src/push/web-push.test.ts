import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { readVapid, startPushService, testBrowser } from "./testing";
import {
  encryptPayload,
  generateVapidKeys,
  isPushKey,
  isVapidPair,
  pushSubject,
  sendWebPush,
  vapidHeader,
} from "./web-push";

const bytes = (text: string) => Buffer.from(text, "base64url");

test("the encrypted body matches RFC 8291's worked example (appendix A) byte for byte", () => {
  const body = encryptPayload(
    {
      endpoint: "https://push.example.net/push/JzLQ3raZJfFBR0aqvOMsLrt54w4rJUsV",
      keys: {
        p256dh:
          "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
        auth: "BTBZMqHH6r4Tts7J_aSIgg",
      },
    },
    Buffer.from("When I grow up, I want to be a watermelon"),
    {
      salt: bytes("DGv6ra1nlYgDCS1FRnbzlw"),
      senderPrivateKey: bytes("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"),
    },
  );
  assert.equal(
    body.toString("base64url"),
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
  );
});

test("the browser a push was encrypted for reads it back", () => {
  const browser = testBrowser();
  const payload = JSON.stringify({ title: "Ada", body: "Bitti ✓" });
  const body = encryptPayload(browser.subscription("https://push.example/x"), Buffer.from(payload));
  assert.equal(browser.read(body), payload);
});

test("the VAPID token is signed for the push service's origin and verifies with the public key", () => {
  const keys = generateVapidKeys();
  const now = Date.UTC(2026, 10, 29);
  const header = vapidHeader(
    "https://fcm.googleapis.com/fcm/send/abc",
    keys,
    "https://novogent.example",
    now,
  );
  const { claims, publicKey } = readVapid(header);
  assert.equal(publicKey, keys.publicKey);
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  assert.equal(claims.sub, "https://novogent.example");
  assert.equal(claims.exp, now / 1000 + 12 * 60 * 60);
});

test("only a real key pair and a point on the curve pass as keys", () => {
  const keys = generateVapidKeys();
  assert.ok(isVapidPair(keys));
  assert.ok(!isVapidPair({ ...keys, publicKey: generateVapidKeys().publicKey }));
  assert.ok(!isVapidPair({ publicKey: "x", privateKey: "y" }));
  assert.ok(isPushKey(keys.publicKey));
  const random = Buffer.alloc(65, 7);
  random[0] = 4;
  assert.ok(!isPushKey(random.toString("base64url")));
});

let service: Awaited<ReturnType<typeof startPushService>>;
before(async () => {
  service = await startPushService();
});
after(() => service.close());

test("a push reaches the push service encrypted, signed and marked to wake a phone", async () => {
  const browser = testBrowser();
  const keys = generateVapidKeys();
  const subscription = browser.subscription(`${service.url}/push/one`);
  const result = await sendWebPush(subscription, '{"title":"Ada"}', keys, "https://x.example", {
    ttl: 3600,
    urgency: "high",
  });
  assert.deepEqual(result, { status: 201, gone: false });
  const push = service.received.at(-1);
  assert.ok(push);
  assert.equal(push.path, "/push/one");
  assert.equal(push.headers["content-encoding"], "aes128gcm");
  assert.equal(push.headers.ttl, "3600");
  assert.equal(push.headers.urgency, "high");
  assert.equal(readVapid(String(push.headers.authorization)).claims.aud, service.url);
  assert.equal(browser.read(push.body), '{"title":"Ada"}');
});

test("a subscription the push service calls gone says so; an unreachable one is a result", async () => {
  const browser = testBrowser();
  const keys = generateVapidKeys();
  const options = { ttl: 60, urgency: "high" } as const;
  service.answer(410);
  const gone = await sendWebPush(
    browser.subscription(`${service.url}/p`),
    "{}",
    keys,
    "x",
    options,
  );
  assert.deepEqual(gone, { status: 410, gone: true });
  service.answer(429);
  const busy = await sendWebPush(
    browser.subscription(`${service.url}/p`),
    "{}",
    keys,
    "x",
    options,
  );
  assert.deepEqual(busy, { status: 429, gone: false });
  service.answer(201);
  const away = await sendWebPush(
    browser.subscription("http://127.0.0.1:1/p"),
    "{}",
    keys,
    "x",
    options,
  );
  assert.deepEqual(away, { status: 0, gone: false });
});

test("pushes are signed with the installation's first public https address", () => {
  assert.equal(
    pushSubject(["http://localhost:5731", "https://localhost", "https://acme.example.com/app"]),
    "https://acme.example.com",
  );
  assert.equal(
    pushSubject(["http://localhost:5731", "https://192.168.1.4", "https://box.local", "x"]),
    null,
  );
});
