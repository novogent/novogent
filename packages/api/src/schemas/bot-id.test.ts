import assert from "node:assert/strict";
import { test } from "node:test";

import { botIdSchema } from "./bots.ts";
import { decisionsInputSchema, memberKeySchema, operatingPolicySchema } from "./company.ts";
import { botChoicesSchema } from "./notifications.ts";
import { reportSummarySchema } from "./reports.ts";

test("the company validates Bot references consistently, including keys in records", () => {
  for (const id of ["ada", "b~" + "1".repeat(32), "", "../other", "person:alice"]) {
    const valid = botIdSchema.safeParse(id).success;
    assert.equal(memberKeySchema.safeParse(`bot:${id}`).success, valid);
    assert.equal(operatingPolicySchema.shape.reviewBot.safeParse(id).success, valid);
    assert.equal(decisionsInputSchema.safeParse({ bot: id }).success, valid);
    assert.equal(reportSummarySchema.shape.botId.safeParse(id).success, valid);
    assert.equal(
      botChoicesSchema.safeParse({ default: "all", bots: { [id]: "off" } }).success,
      valid,
    );
  }
  assert.ok(memberKeySchema.safeParse("person:team_member-1").success);
  assert.ok(!memberKeySchema.safeParse("person:bot:ada").success);
});
