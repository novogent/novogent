import assert from "node:assert/strict";
import { mock, test } from "node:test";

import type { Ring } from "./attention.ts";
import { CompanyFollower } from "./follower.ts";

/** A Bot calls on its own judgment, as the live stream says it. */
const ringingCall = (hideContent: boolean) => ({
  type: "call",
  call: {
    id: "5b0c2b5e-5a55-4a0c-9f2c-1f8f3f0f6a11",
    botId: `b~${"a".repeat(32)}`,
    botName: "Ada",
    topic: null,
    why: { kind: "own", text: "The invoice is due at five", ifWaits: "The order is cancelled." },
    hideContent,
  },
});

test("a call rings as a note with both sentences, or none of them where content is hidden", async () => {
  const rings: (Ring | null)[] = [];
  const events = [ringingCall(false), ringingCall(true), { type: "call", call: null }];
  const settled: unknown[] = [];
  const follower = new CompanyFollower({
    server: "http://company.test",
    fetch: async (url, init) => {
      const path = new URL(url).pathname;
      if (path === "/api/auth/get-session") return Response.json({ session: { id: "s" } });
      if (path === "/rpc/notifications/settleCall") {
        settled.push(JSON.parse(await new Response(init.body).text()));
        return json({ call: null });
      }
      if (path !== "/rpc/live/watch") return json(null, 404);
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          for (const event of events)
            controller.enqueue(
              new TextEncoder().encode(
                `event: message\ndata: ${JSON.stringify({ json: event })}\n\n`,
              ),
            );
          init.signal?.addEventListener("abort", () => controller.close(), { once: true });
        },
      });
      return new Response(body, { headers: { "content-type": "text/event-stream" } });
    },
    seen: {},
    language: "en",
    attention: () => undefined,
    note: () => undefined,
    ring: (ring) => rings.push(ring),
    look: () => undefined,
    signedOut: () => undefined,
  });
  try {
    for (let tries = 0; tries < 200 && rings.filter(Boolean).length < 2; tries += 1)
      await new Promise((resolve) => setTimeout(resolve, 10));
    const [open, hidden] = rings.filter((ring) => ring !== null);
    assert.equal(open?.body, "The invoice is due at five. The order is cancelled.");
    assert.deepEqual([open?.answer, open?.decline, open?.silent], ["Answer", "Decline", false]);
    assert.ok(hidden && !hidden.body.includes("invoice") && !hidden.body.includes("cancelled"));
    assert.equal(rings.at(-1), null, "it stops once the call is over");
    await follower.decline(ringingCall(false).call.id);
    assert.deepEqual(settled, [{ json: { id: ringingCall(false).call.id, as: "decline" } }]);
  } finally {
    follower.stop();
  }
});

const CHECK_MS = 60_000;
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify({ json: value }), {
    status,
    headers: { "content-type": "application/json" },
  });

test("a first read that fails is read again, so the company's page can still close", async () => {
  mock.timers.enable({ apis: ["setInterval"] });
  const roster = {
    type: "roster",
    roster: {
      status: "ready",
      bots: [],
      sections: [],
      canSort: false,
      primaryId: null,
      canMake: true,
      owner: true,
    },
  };
  let reads = 0;
  const follower = new CompanyFollower({
    server: "http://company.test",
    fetch: async (url, init) => {
      const path = new URL(url).pathname;
      if (path === "/api/auth/get-session") return Response.json({ session: { id: "s" } });
      if (path === "/rpc/company/waiting") {
        reads += 1;
        return reads === 1
          ? json({ defined: false, code: "SERVICE_UNAVAILABLE", status: 503, message: "" }, 503)
          : json({ decisions: [] });
      }
      if (path === "/rpc/budget/state")
        return json({ defined: false, code: "FORBIDDEN", status: 403, message: "" }, 403);
      if (path === "/rpc/live/watch") {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              new TextEncoder().encode(
                `event: message\ndata: ${JSON.stringify({ json: roster })}\n\n`,
              ),
            );
            init.signal?.addEventListener("abort", () => controller.close(), { once: true });
          },
        });
        return new Response(body, { headers: { "content-type": "text/event-stream" } });
      }
      return json(null, 404);
    },
    seen: {},
    language: "en",
    attention: () => undefined,
    note: () => undefined,
    ring: () => undefined,
    look: () => undefined,
    signedOut: () => undefined,
  });
  try {
    let ready = false;
    void follower.ready.then(() => (ready = true));
    const until = async (met: () => boolean) => {
      for (let tries = 0; tries < 200 && !met(); tries += 1)
        await new Promise((resolve) => setTimeout(resolve, 10));
    };
    await until(() => reads === 1);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(ready, false, "what waits is not known yet");
    mock.timers.tick(CHECK_MS);
    await until(() => ready);
    assert.equal(reads, 2);
    assert.equal(ready, true);
  } finally {
    follower.stop();
    mock.timers.reset();
  }
});
