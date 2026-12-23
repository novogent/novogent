import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { CompanyFollower } from "./follower.ts";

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
