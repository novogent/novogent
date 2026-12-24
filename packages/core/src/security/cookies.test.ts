import assert from "node:assert/strict";
import { test } from "node:test";

import { cookieAfter } from "./cookies.ts";

test("an answer's cookies join the kept ones, whatever its dates hold", () => {
  assert.equal(
    cookieAfter(
      "a=1; b=2",
      "b=3; Path=/; Expires=Wed, 21 Oct 2026 07:28:00 GMT, __Secure-c=x.y%3D; HttpOnly; Max-Age=60",
    ),
    "a=1; b=3; __Secure-c=x.y%3D",
  );
  assert.equal(cookieAfter("a=1", null), "a=1");
});

test("a cookie the server ends is gone", () => {
  assert.equal(cookieAfter("a=1; b=2", "a=; Max-Age=0; Path=/"), "b=2");
});
