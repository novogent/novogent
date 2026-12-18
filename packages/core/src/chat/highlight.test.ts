import assert from "node:assert/strict";
import { test } from "node:test";

import { highlightCode } from "./highlight.ts";

test("a fenced block in a known language comes back as coloured runs that rebuild the code", async () => {
  const code = 'const greeting = "merhaba"; // hi\nreturn 42;';
  const tokens = await highlightCode("TypeScript", code);
  assert.ok(tokens);
  assert.equal(tokens.map((token) => token.text).join(""), code);
  const kindOf = (text: string) => tokens.find((token) => token.text.includes(text))?.kind;
  assert.equal(kindOf("const"), "keyword");
  assert.equal(kindOf('"merhaba"'), "string");
  assert.equal(kindOf("// hi"), "comment");
  assert.equal(kindOf("42"), "number");
});

test("a block with no language, an unknown one or too much code stays plain", async () => {
  assert.equal(await highlightCode("", "const a = 1;"), null);
  assert.equal(await highlightCode("klingon", "const a = 1;"), null);
  assert.equal(await highlightCode("ts", "x".repeat(20_001)), null);
});
