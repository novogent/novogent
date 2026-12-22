import assert from "node:assert/strict";
import { test } from "node:test";

import { clientAddress, trustedProxies } from "./client-address";

const from = (forwarded: string | null, remote: string, configured?: string) =>
  clientAddress(
    new Headers(forwarded === null ? {} : { "x-forwarded-for": forwarded }),
    remote,
    trustedProxies(configured),
  );

test("a direct caller is known by its connection, whatever header it writes", () => {
  assert.equal(from("203.0.113.9", "192.168.1.30"), "192.168.1.30");
  assert.equal(from("203.0.113.9", "::ffff:192.168.1.30"), "192.168.1.30");
  assert.equal(from(null, "127.0.0.1"), "127.0.0.1");
});

test("a trusted proxy names the visitor, and what the visitor wrote before it is ignored", () => {
  assert.equal(from("198.51.100.7", "127.0.0.1"), "198.51.100.7");
  assert.equal(from("203.0.113.9, 198.51.100.7", "::1"), "198.51.100.7");
  assert.equal(from("203.0.113.9, nonsense", "127.0.0.1"), "127.0.0.1");
  assert.equal(from("198.51.100.7, 172.18.0.4", "172.18.0.2", "172.16.0.0/12"), "198.51.100.7");
  assert.throws(() => trustedProxies("proxy.example.test"), /TRUSTED_PROXIES/);
  assert.throws(() => trustedProxies("10.0.0.0/64"), /TRUSTED_PROXIES/);
});
