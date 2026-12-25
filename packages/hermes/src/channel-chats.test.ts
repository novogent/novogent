import assert from "node:assert/strict";
import { test } from "node:test";

import type { HermesApi } from "./api";
import { readChat } from "./channel-chats";

test("a chat with one side is private under each name Hermes has for it, and a room is a group", async () => {
  const kindOf = async (chat_type: string | null) => {
    const chat = {
      id: "c1",
      platform: "telegram",
      chat_type,
      accounts: ["42"],
      sure: true,
      recent: [],
    };
    const api: Pick<HermesApi, "request"> = {
      request: async (_method, _path, { schema }) => schema.parse({ chat }),
    };
    return (await readChat(api, "ada", "c1"))?.group;
  };
  for (const kind of [null, "", "dm", "private", "direct"]) assert.equal(await kindOf(kind), false);
  for (const kind of ["group", "channel", "thread", "room"]) assert.equal(await kindOf(kind), true);
});
