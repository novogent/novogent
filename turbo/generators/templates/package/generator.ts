import { execFileSync } from "node:child_process";
import type { PlopTypes } from "@turbo/gen";

const NAME = /^[a-z][a-z0-9-]*$/;

/** `pnpm gen package`: a workspace package with Novogent's manifest, tsconfig and test conventions. */
export function createPackageGenerator(plop: PlopTypes.NodePlopAPI): void {
  plop.setGenerator("package", {
    description: "Create a workspace package under packages/",
    prompts: [
      {
        type: "input",
        name: "name",
        message: "Package name without the @novogent/ prefix (kebab-case):",
        validate: (value: string) =>
          NAME.test(value.replace(/^@novogent\//, "")) ||
          "Use lowercase letters, digits and dashes.",
      },
      {
        type: "input",
        name: "summary",
        message: "One sentence: what does this package own?",
      },
    ],
    actions: [
      (answers) => {
        if (typeof answers.name === "string")
          answers.name = answers.name.replace(/^@novogent\//, "");
        return "Name normalized";
      },
      {
        type: "add",
        path: "packages/{{ name }}/package.json",
        templateFile: "templates/package/package.json.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/tsconfig.json",
        templateFile: "templates/package/tsconfig.json.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/index.ts",
        templateFile: "templates/package/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/index.test.ts",
        templateFile: "templates/package/index.test.ts.hbs",
      },
      (answers) => {
        // Dependencies are added afterwards through the catalog (AGENTS.md "Buy before build, in this order"),
        // so the generator only links the new package and formats what it wrote.
        execFileSync("pnpm", ["install"], { stdio: "inherit" });
        execFileSync("pnpm", ["exec", "oxfmt", `packages/${String(answers.name)}`], {
          stdio: "inherit",
        });
        return "Package created";
      },
    ],
  });
}
