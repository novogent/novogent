import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { localeParity } from "../../../src/checks/locale-parity";
import {
  filterAccepts,
  messages,
  runCheck,
  runCheckInTree,
  withTree,
} from "../../helpers/run-check";

const EN_DIR = "packages/i18n/src/locales/en";
const TR_DIR = "packages/i18n/src/locales/tr";
const EN_COMMON = `${EN_DIR}/common.ts`;
const EN_CHAT = `${EN_DIR}/chat.ts`;
const EN_INDEX = `${EN_DIR}/index.ts`;
const TR_COMMON = `${TR_DIR}/common.ts`;
const TR_CHAT = `${TR_DIR}/chat.ts`;
const TR_INDEX = `${TR_DIR}/index.ts`;

const english = {
  [EN_COMMON]: `export const common = { retry: "Try again", back: "Back" } as const;\n`,
  [EN_CHAT]: `export const chat = {\n  placeholder: "Message {{name}}",\n  send: "Send",\n} as const;\n`,
  [EN_INDEX]: `import { chat } from "./chat";\nimport { common } from "./common";\n\nexport const en = { common, chat } as const;\n`,
};

const turkish = (chat: string, common = `{ retry: "Tekrar dene", back: "Geri" }`) => ({
  [TR_COMMON]: `export const common = ${common};\n`,
  [TR_CHAT]: `export const chat = ${chat};\n`,
  [TR_INDEX]: `import { chat } from "./chat";\nimport { common } from "./common";\n\nexport const tr = { common, chat };\n`,
});

describe("locale-parity", () => {
  it("reads the locale group files and indexes only", () => {
    expect(filterAccepts(localeParity, EN_CHAT)).toBe(true);
    expect(filterAccepts(localeParity, TR_INDEX)).toBe(true);
    expect(filterAccepts(localeParity, "packages/i18n/src/index.ts")).toBe(false);
  });

  it("allows languages with the same keys and variables", () => {
    const tree = {
      ...english,
      ...turkish(`{ placeholder: "{{name}} adlı Bot'a yaz", send: "Gönder" }`),
    };
    const violations = withTree(tree, (root) => runCheckInTree(localeParity, root, TR_CHAT));
    expect(violations).toEqual([]);
  });

  it("refuses a key in one language only and a dropped variable", () => {
    const tree = {
      ...english,
      ...turkish(
        `{\n  placeholder: "Bot'a yaz",\n  send: "Gönder",\n}`,
        `{\n  retry: "Tekrar dene",\n  extra: "Fazla",\n}`,
      ),
    };
    const violations = withTree(tree, (root) => runCheckInTree(localeParity, root, EN_CHAT));
    expect(messages(violations)).toEqual([
      `Key "common.extra" is missing from ${EN_DIR} (present in ${TR_COMMON}).`,
      `Key "common.back" is missing from ${TR_DIR} (present in ${EN_COMMON}).`,
      `"chat.placeholder" uses {{none}} in ${TR_CHAT} but {{name}} in ${EN_CHAT}.`,
    ]);
    expect(violations.map((v) => [v.file, v.line])).toEqual([
      [EN_COMMON, 1],
      [TR_COMMON, 1],
      [TR_CHAT, 2],
    ]);
  });

  it("lets a language translated in batches lack keys, and refuses changed variables there", () => {
    const written = {
      ...english,
      ...turkish(`{ placeholder: "{{name}} adlı Bot'a yaz", send: "Gönder" }`),
    };
    const spanish = (chat: string) => ({
      "packages/i18n/src/locales/es/chat.ts": `export const chat = ${chat};\n`,
      "packages/i18n/src/locales/es/index.ts": `import { chat } from "./chat";\n\nexport const es = { chat };\n`,
    });
    const run = (chat: string) =>
      messages(
        withTree({ ...written, ...spanish(chat) }, (root) =>
          runCheckInTree(localeParity, root, EN_CHAT),
        ),
      );
    expect(run(`{ placeholder: "Escribe a {{name}}", dropped: "Texto antiguo" }`)).toEqual([]);
    expect(run(`{ placeholder: "Escribe" }`)).toHaveLength(1);
  });

  it("refuses a key that is both a text and a counted text", () => {
    const both = `{ placeholder: "{{name}}", send: "S", later: "Later", later_other: "{{count}} later" }`;
    const tree = {
      "packages/i18n/src/locales/en/chat.ts": `export const chat = ${both};\n`,
      "packages/i18n/src/locales/en/index.ts": `import { chat } from "./chat";\n\nexport const en = { chat };\n`,
      ...turkish(both),
    };
    const found = messages(withTree(tree, (root) => runCheckInTree(localeParity, root, EN_CHAT)));
    expect(found.filter((each) => each.includes("is both a text and the counted"))).toHaveLength(2);
  });

  it("refuses a group file the index leaves out", () => {
    const tree = {
      ...english,
      [EN_INDEX]: `import { common } from "./common";\n\nexport const en = { common } as const;\n`,
      ...turkish(`{ placeholder: "{{name}} adlı Bot'a yaz", send: "Gönder" }`),
    };
    const violations = withTree(tree, (root) => runCheckInTree(localeParity, root, EN_CHAT));
    expect(messages(violations)).toEqual([
      `Group "chat" (${EN_CHAT}) is not joined in ${EN_INDEX}, so the app never sees it.`,
    ]);
    const loaded = {
      ...tree,
      "packages/i18n/src/catalog.ts": `export const chat = () => import("./locales/en/chat");\n`,
    };
    expect(withTree(loaded, (root) => runCheckInTree(localeParity, root, EN_CHAT))).toEqual([]);
  });

  it("judges a staged run by the index, not by unfinished files beside it", () => {
    const tree = {
      ...english,
      ...turkish(`{ placeholder: "{{name}} adlı Bot'a yaz", send: "Gönder" }`),
    };
    withTree(tree, (root) => {
      const git = (...args: string[]) =>
        execFileSync("git", args, { cwd: root.root, stdio: "ignore" });
      git("init", "-q");
      git("add", ".");
      // Another contributor's English group, not yet translated or joined, sits in the tree only.
      writeFileSync(
        join(root.root, `${EN_DIR}/draft.ts`),
        `export const draft = { title: "Draft" } as const;\n`,
      );
      expect(messages(runCheckInTree(localeParity, root, EN_CHAT, "staged"))).toEqual([]);
      expect(messages(runCheckInTree(localeParity, root, EN_CHAT, "all"))).toContain(
        `Group "draft" (${EN_DIR}/draft.ts) is not joined in ${EN_INDEX}, so the app never sees it.`,
      );
    });
  });

  it("reports once when both languages are in the run, and when one is missing", () => {
    withTree(english, (tree) => {
      const first = runCheck(localeParity, {
        relativePath: EN_CHAT,
        content: english[EN_CHAT],
        runFiles: [EN_CHAT, TR_CHAT],
        repoRoot: tree.root,
      });
      expect(messages(first)).toEqual([`Locale tr has no catalog files in ${TR_DIR}.`]);
      const second = runCheck(localeParity, {
        relativePath: TR_CHAT,
        content: "",
        runFiles: [EN_CHAT, TR_CHAT],
        repoRoot: tree.root,
      });
      expect(second).toEqual([]);
    });
  });
});
