import assert from "node:assert/strict";
import { test } from "node:test";

import { parseEnv, renderEnv } from "./state.ts";

test("the env file keeps every value through a write and a read", () => {
  const values = {
    PATH: "/usr/local/bin:/usr/bin",
    NOVOGENT_URL: "https://novogent.example.com",
    TRUSTED_ORIGINS: "http://localhost:5731,http://192.168.1.20:5731",
    NOVOGENT_WORKSPACE: "/home/ada/My Work",
  };
  const text = renderEnv({ ...values, HERMES_HOME: undefined, HOST: "" }, "header");
  assert.deepEqual(parseEnv(text), values);
});

test("a value with a line break is refused instead of splitting the file", () => {
  assert.throws(() => renderEnv({ NOVOGENT_URL: "https://a.example\nHOST=0.0.0.0" }, "header"));
});
