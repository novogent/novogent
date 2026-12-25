import assert from "node:assert/strict";
import { test } from "node:test";

import { templateInstall } from "@novogent/db/schema/templates";
import { createTestDatabase } from "@novogent/db/testing";
import { eq } from "drizzle-orm";

import { afterCheck } from "./check";
import { companyIsSetUp, recordInstall } from "./installs";

test("a company's first plan waits for one yes, and a later one a person asked for does not", async () => {
  const { db, close } = createTestDatabase();
  try {
    const actor = { kind: "system", id: null } as const;
    const from = { template: "agency", version: "1.0.0" };
    await recordInstall(db, actor, { kind: "role", ...from });
    const plan = await recordInstall(db, actor, { kind: "company", ...from });
    assert.equal(await companyIsSetUp(db), false, "a started plan is not an agreed one");
    assert.match(afterCheck(true, false), /show it now .* ask once/);

    await db
      .update(templateInstall)
      .set({ appliedAt: new Date() })
      .where(eq(templateInstall.id, plan.id));
    await recordInstall(db, actor, { kind: "company", ...from });
    assert.equal(await companyIsSetUp(db), true, "a new draft does not ask for the yes again");
    assert.match(afterCheck(true, true), /run plans\.apply now/);
    assert.doesNotMatch(afterCheck(false, true), /plans\.apply/);
  } finally {
    close();
  }
});
