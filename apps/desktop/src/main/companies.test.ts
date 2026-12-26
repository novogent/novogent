import assert from "node:assert/strict";
import { test } from "node:test";

import { companyLabels } from "./companies.ts";

test("two workspaces that read the same are told apart by their host", () => {
  const names: Record<string, string> = { a: "Acme", b: "Ac\u200bme ", c: "Books" };
  const companies = ["a", "b", "c"].map((id) => ({ id, server: `https://${id}.example.test` }));
  const nameOf = ({ id }: { id: string }) => names[id];
  const [first, second, third] = companyLabels(companies, nameOf);
  assert.equal(first, "Acme (a.example.test)");
  assert.match(second ?? "", /\(b\.example\.test\)$/);
  assert.equal(third, "Books");
  assert.deepEqual(companyLabels(companies.slice(2), nameOf), ["Books"]);
});
