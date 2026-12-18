import assert from "node:assert/strict";
import { test } from "node:test";

import { cardBrand, cardLabel, expiryYears, isCardNumber, isSite, siteName } from "./passwords.ts";

test("the Luhn check accepts a test card and refuses a mistyped digit", () => {
  assert.equal(isCardNumber("4242 4242 4242 4242"), true);
  assert.equal(isCardNumber("4242 4242 4242 4241"), false);
  assert.equal(isCardNumber("4242"), false);
});

test("a card without a name of its own is called by its network and last four digits", () => {
  assert.equal(cardBrand("5555555555554444"), "mastercard");
  assert.equal(cardBrand("378282246310005"), "amex");
  assert.equal(cardLabel("4242424242424242", "Card"), "Visa •••• 4242");
  assert.equal(cardLabel("1234567890123", "Kart"), "Kart •••• 0123");
});

test("a site reads as its host, and a bare host counts as a site", () => {
  assert.equal(siteName("https://github.com"), "github.com");
  assert.equal(siteName("https://shop.example:8443"), "shop.example:8443");
  assert.equal(isSite("github.com"), true);
  assert.equal(isSite("https://github.com/login"), true);
  assert.equal(isSite("not a site"), false);
  assert.equal(isSite("ftp://files.example"), false);
});

test("a card's expiry offers this year and the fifteen after it", () => {
  const years = expiryYears(new Date("2026-11-28T00:00:00Z"));
  assert.equal(years[0], "2026");
  assert.equal(years.length, 16);
});
