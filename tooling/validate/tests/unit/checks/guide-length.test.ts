import { afterEach, describe, expect, it } from "vitest";

import { guideLength } from "../../../src/checks/guide-length";
import {
  createFixtureTree,
  filterAccepts,
  messages,
  runCheckInTree,
  type FixtureTree,
} from "../../helpers/run-check";

const GUIDE = "hermes-plugin/skills/guide/SKILL.md";
const FRONT = "---\nname: guide\ndescription: long enough to count\n---\n\n";

let tree: FixtureTree | undefined;
afterEach(() => tree?.cleanup());

const check = (text: string, owner = "TEXT_MAX_CHARS = 1_0\n") => {
  tree = createFixtureTree({ [GUIDE]: `${FRONT}${text}\n`, "hermes-plugin/guide.py": owner });
  return messages(runCheckInTree(guideLength, tree, GUIDE));
};

describe("guide-length", () => {
  it("allows a text at the limit, without its front matter and by code points", () => {
    expect(check(`${"a".repeat(9)}\u{1D400}`)).toEqual([]);
    expect(filterAccepts(guideLength, "hermes-plugin/skills/guide/references/work.md")).toBe(false);
  });

  it("refuses a longer text and a missing limit", () => {
    expect(check("a".repeat(12))).toEqual([
      "The guide's text has 12 characters, 2 more than the 10 a Bot is told whole.",
    ]);
    tree?.cleanup();
    expect(check("a", "")).toHaveLength(1);
  });
});
