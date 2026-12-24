import assert from "node:assert/strict";
import { test } from "node:test";

import { pairingLink, readPairingLink } from "./pairing-link.ts";

const code = "a_-4".repeat(10) + "xyz";

test("a pairing link gives back its addresses in order and its code", () => {
  const pairing = {
    addresses: ["https://novogent.example.com", "http://192.168.1.5:5732"],
    code,
  };
  assert.deepEqual(readPairingLink(pairingLink(pairing)), pairing);
});

test("a link with no usable address, no code or another purpose is refused", () => {
  assert.equal(
    readPairingLink(pairingLink({ addresses: ["http://novogent.example.com"], code })),
    null,
  );
  assert.equal(
    readPairingLink(pairingLink({ addresses: ["https://a.example"], code: "short" })),
    null,
  );
  assert.equal(readPairingLink("https://a.example/pair?code=" + code), null);
});
