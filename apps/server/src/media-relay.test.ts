import { testGrant, testPerson } from "@novogent/api/access/access.fixtures";
import { enrollmentFixture } from "@novogent/api/company/enrollment.fixtures";
import { accessChanged } from "@novogent/auth/bot-access";
import { botBinding } from "@novogent/db/schema/installations";
import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { test, type TestContext } from "node:test";
import type { WebSocket } from "ws";

import { relayMedia } from "./media-relay";
import type { SocketPerson } from "./sockets";

/** A socket the relay believes is open, which says when the relay closes it. */
class Browser extends EventEmitter {
  readonly OPEN = 1;
  readyState = 1;
  bufferedAmount = 0;
  send() {}
  ping() {}
  close(code: number) {
    this.readyState = 3;
    this.emit("close", code);
  }
}

async function open(t: TestContext, rights: "message" | "manage") {
  const { db } = await enrollmentFixture(t);
  const [bot] = await db.select().from(botBinding).limit(1);
  assert.ok(bot);
  const session = await testPerson(db, "mert");
  await testGrant(db, "mert", bot.botId, rights);
  let reached = 0;
  const browser = new Browser();
  t.after(() => browser.emit("close", 1000));
  const person = {
    userId: "mert",
    headers: new Headers(),
    session,
    signIn: { getSession: async () => session },
    server: {
      db,
      installations: {
        followConnections: () => () => undefined,
        remoteBinding: async () => undefined,
      },
      // The call to Hermes stays open, so what ends the socket is the right alone.
      hermes: () => {
        reached += 1;
        return new Promise(() => undefined);
      },
      trustedOrigins: [],
    },
  } as unknown as SocketPerson;
  relayMedia(browser as unknown as WebSocket, person, bot.botId);
  return { db, browser, botId: bot.botId, reached: () => reached };
}

test("a call with a Bot the person may manage but not message closes before Hermes hears of it", async (t) => {
  const { browser, reached } = await open(t, "manage");
  await once(browser, "close");
  assert.equal(reached(), 0);
});

test("a call ends when the right to message the Bot is taken away", async (t) => {
  const { db, browser, botId } = await open(t, "message");
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(browser.readyState, browser.OPEN);
  const closed = once(browser, "close");
  await testGrant(db, "mert", botId, "manage");
  accessChanged(db);
  await closed;
});
