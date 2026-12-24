import assert from "node:assert/strict";
import { test } from "node:test";

import { cookieAfter, cookieHeader, sessionTokenOf } from "./cookies.ts";

test("an answer's cookies join the kept ones, whatever its dates hold", () => {
  assert.equal(
    cookieAfter(
      "a=1; b=2",
      "b=3; Path=/; Expires=Wed, 21 Oct 2026 07:28:00 GMT, __Secure-c=x.y%3D; HttpOnly; Max-Age=60",
    ),
    "a=1; b=3; c=x.y%3D",
  );
  assert.equal(cookieAfter("a=1", null), "a=1");
});

test("a cookie the server ends is gone, under either of its names", () => {
  assert.equal(cookieAfter("a=1; b=2", "__Secure-a=; Max-Age=0; Path=/"), "b=2");
});

test("a sign-in is sent under both names and names its token", () => {
  assert.equal(cookieHeader("a=1; b=2"), "a=1; __Secure-a=1; b=2; __Secure-b=2");
  assert.equal(cookieHeader(""), "");
  assert.equal(sessionTokenOf("x=1; better-auth.session_token=tok.sig%3D"), "tok");
  assert.equal(sessionTokenOf("x=1"), null);
});
