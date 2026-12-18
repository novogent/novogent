import assert from "node:assert/strict";
import { test } from "node:test";

import { signInOriginsFor, trustedOriginsFor, type AuthConfig } from "./origins.ts";

const base: AuthConfig = {
  NODE_ENV: "production",
  BETTER_AUTH_URL: "https://novogent.example",
  BETTER_AUTH_SECRET: "x".repeat(32),
  CORS_ORIGIN: "https://app.novogent.example",
};

test("a real installation trusts its web app, its extra origins and the app scheme only", () => {
  assert.deepEqual(
    trustedOriginsFor({ ...base, TRUSTED_ORIGINS: " https://tunnel.example , app://desktop " }),
    ["https://app.novogent.example", "https://tunnel.example", "app://desktop", "novogent://"],
  );
});

test("the Expo development origins are trusted in development only", () => {
  assert.ok(trustedOriginsFor({ ...base, NODE_ENV: "development" }).includes("exp://"));
  assert.ok(!trustedOriginsFor(base).includes("exp://"));
  assert.ok(!trustedOriginsFor({ ...base, NODE_ENV: "test" }).includes("http://localhost:5733"));
});

test("sign-in answers at the server's own address and the trusted web origins, never an app scheme", () => {
  assert.deepEqual(
    signInOriginsFor({ ...base, TRUSTED_ORIGINS: " https://tunnel.example , app://desktop " }),
    ["https://novogent.example", "https://app.novogent.example", "https://tunnel.example"],
  );
});

test("a value that is not an origin is refused at start-up", () => {
  assert.throws(
    () => trustedOriginsFor({ ...base, TRUSTED_ORIGINS: "tunnel.example" }),
    /not an origin/,
  );
});
