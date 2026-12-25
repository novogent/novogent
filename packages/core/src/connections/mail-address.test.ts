import assert from "node:assert/strict";
import { test } from "node:test";

import { mailContact, mailServers } from "./mail-address.ts";

test("a known service's servers come from the address, any other mailbox names its own", () => {
  assert.deepEqual(mailServers(" Ada@Gmail.com "), {
    imap: "imap.gmail.com",
    smtp: "smtp.gmail.com",
  });
  assert.equal(mailServers("ada@office.test"), null);
  assert.equal(mailServers("gmail.com"), null);
});

test("a name cannot add lines or fields to the contact", () => {
  const card = mailContact("Ada; Lead,\nEMAIL:other@out.test", "ada@office.test").split("\r\n");
  assert.equal(card.length, 7);
  assert.equal(card[3], "FN:Ada\\; Lead\\, EMAIL:other@out.test");
  assert.equal(card[4], "EMAIL;TYPE=INTERNET:ada@office.test");
});
