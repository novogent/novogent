import { describe, expect, it } from "vitest";

import { validatorRegistration } from "../../../src/checks/validator-registration";
import { filterAccepts, messages, runCheckInTree, withTree } from "../../helpers/run-check";

const MODULE = "tooling/validate/src/checks/locale-parity.ts";
const REGISTRY = "tooling/validate/src/checks/index.ts";
const TEST = "tooling/validate/tests/unit/checks/locale-parity.test.ts";

const definition = (id: string) =>
  `import type { CheckDefinition } from "../types";\nconst CHECK_ID = "${id}";\nexport const localeParity: CheckDefinition = { id: CHECK_ID, name: "x", severity: "error", fileFilter: () => true, check: () => [] };\n`;

const registry = (listed: boolean) =>
  `import { localeParity } from "./locale-parity";\nexport const checks: CheckDefinition[] = [${listed ? "localeParity" : ""}];\n`;

describe("validator-registration", () => {
  it("reads check modules, not the registry", () => {
    expect(filterAccepts(validatorRegistration, MODULE)).toBe(true);
    expect(filterAccepts(validatorRegistration, REGISTRY)).toBe(false);
    expect(filterAccepts(validatorRegistration, "tooling/validate/src/runner.ts")).toBe(false);
  });

  it("allows a module that is registered, named after its id and tested", () => {
    withTree(
      { [MODULE]: definition("locale-parity"), [REGISTRY]: registry(true), [TEST]: "" },
      (tree) => {
        expect(runCheckInTree(validatorRegistration, tree, MODULE)).toEqual([]);
      },
    );
  });

  it("refuses an unlisted module, a mismatched id and a missing test", () => {
    withTree({ [MODULE]: definition("locale-parity"), [REGISTRY]: registry(false) }, (tree) => {
      expect(messages(runCheckInTree(validatorRegistration, tree, MODULE))).toEqual([
        `${REGISTRY} imports localeParity but does not list it in \`checks\`; the check never runs.`,
        "The check has no test file at tooling/validate/tests/unit/checks/locale-parity.test.ts.",
      ]);
    });
    withTree(
      { [MODULE]: definition("locale-sync"), [REGISTRY]: registry(true), [TEST]: "" },
      (tree) => {
        expect(messages(runCheckInTree(validatorRegistration, tree, MODULE))).toEqual([
          'No exported CheckDefinition in this module declares the id "locale-parity".',
        ]);
      },
    );
  });
});
