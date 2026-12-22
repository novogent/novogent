#!/usr/bin/env node
/**
 * Copies Novogent's shared controls (packages/ui) and design tokens into the guide's app template,
 * so an app a Bot builds draws with the controls, type and colours of Novogent's own screens. The
 * template is a project of its own, built outside the workspace, so it gets the files rather than
 * the packages, and the dependency versions the workspace uses with the lockfile npm makes of them.
 *
 * `pnpm app-kit` writes the copy; `pnpm app-kit:check` fails when it is out of date.
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, posix, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

import { readWorkspace } from "./workspace.mjs";

export const TEMPLATE = "hermes-plugin/skills/guide/assets/app";
/** The folder of the template that this script owns whole. */
export const KIT = `${TEMPLATE}/src/novogent`;
/** What `npm ci` installs an app from: the exact version and checksum of every package. */
const LOCK = "package-lock.json";
const REGISTRY = "https://registry.npmjs.org/";

const UI = "packages/ui/src";
// A toast needs the theme provider of the web app, which an app's frame does not have.
const LEFT_OUT = new Set(["sonner.tsx"]);

/** The packages the kit's files may import; each is in the template's manifest. */
const KIT_IMPORTS = ["@base-ui/react", "class-variance-authority", "cn", "lucide-react", "react"];

/** The template's dependencies, each at the version of the first workspace manifest that names it. */
const TEMPLATE_DEPENDENCIES = {
  dependencies: [
    "@base-ui/react",
    "class-variance-authority",
    "cn",
    "lucide-react",
    "react",
    "react-dom",
    "tw-animate-css",
  ],
  devDependencies: [
    "@tailwindcss/vite",
    "@types/react",
    "@types/react-dom",
    "@vitejs/plugin-react",
    "tailwindcss",
    "typescript",
    "vite",
  ],
};
const VERSION_OWNERS = ["packages/ui/package.json", "apps/web/package.json"];

/** Where an `@novogent/...` import of a copied file points inside the kit. */
function kitPath(specifier) {
  if (specifier === "@novogent/tokens") return "ui/lib/scale";
  const match = /^@novogent\/ui\/(lib|hooks|components)\/([\w-]+)$/.exec(specifier);
  if (!match) throw new Error(`the kit cannot carry the import "${specifier}"`);
  const [, folder, name] = match;
  return folder === "components" ? `ui/${name}` : `ui/${folder}/${name}`;
}

/**
 * A copied source file with its Novogent imports pointing into the kit. Any other import must be a
 * package the template installs.
 */
export function localImports(source, file) {
  const from = posix.dirname(file);
  return source.replace(/(from |import )"([^"]+)"/g, (whole, keyword, specifier) => {
    if (specifier.startsWith(".")) return whole;
    if (specifier.startsWith("@novogent/")) {
      const target = posix.relative(from, kitPath(specifier));
      return `${keyword}"${target.startsWith(".") ? target : `./${target}`}"`;
    }
    const name = specifier.startsWith("@")
      ? specifier.split("/").slice(0, 2).join("/")
      : specifier.split("/")[0];
    if (!KIT_IMPORTS.includes(name))
      throw new Error(`${file} imports "${specifier}", which the app template does not install`);
    return whole;
  });
}

const read = (root, path) => readFileSync(join(root, path), "utf8");
const names = (root, folder, ending) =>
  readdirSync(join(root, folder))
    .filter((name) => name.endsWith(ending) && !name.includes(".test."))
    .toSorted();

/** A copied TypeScript file: its source line, then the source without the client directive. */
function copied(root, source, file) {
  const text = read(root, source).replace(/^"use client";\n\n?/, "");
  return `// Novogent's own, copied from ${source} by \`pnpm app-kit\`.\n${localImports(text, file)}`;
}

/** The stylesheet that pulls the kit's styles together, from the web app's global styles. */
function kitSheet(root) {
  const lines = read(root, `${UI}/styles/globals.css`).split("\n");
  const imports = {
    tailwindcss: "tailwindcss",
    "tw-animate-css": "tw-animate-css",
    "shadcn/tailwind.css": "./variants.css",
    "@novogent/tokens/tokens.css": "./tokens.css",
  };
  const kept = lines.flatMap((line) => {
    if (line.startsWith("@source ")) return [];
    const imported = /^@import "([^"]+)";$/.exec(line);
    if (!imported) return [line];
    const to = imports[imported[1]];
    if (!to) throw new Error(`globals.css imports "${imported[1]}", which the kit does not carry`);
    return [`@import "${to}";`];
  });
  return `/* Novogent's base styles, copied from ${UI}/styles/globals.css by \`pnpm app-kit\`. */\n${kept.join("\n")}`;
}

/** Every file of the kit, by its path under `KIT`. */
export async function kitFiles(root) {
  const files = new Map();
  for (const name of names(root, `${UI}/components`, ".tsx")) {
    if (LEFT_OUT.has(name)) continue;
    files.set(`ui/${name}`, copied(root, `${UI}/components/${name}`, `ui/${name}`));
  }
  for (const name of names(root, `${UI}/hooks`, ".ts"))
    files.set(`ui/hooks/${name}`, copied(root, `${UI}/hooks/${name}`, `ui/hooks/${name}`));
  files.set("ui/lib/utils.ts", copied(root, `${UI}/lib/utils.ts`, "ui/lib/utils.ts"));

  const tokens = await import(pathToFileURL(join(root, "packages/tokens/src/index.ts")).href);
  files.set(
    "ui/lib/scale.ts",
    "// Novogent's own type, shadow, corner and tracking steps, from packages/tokens by `pnpm app-kit`.\n" +
      `export const SCALE_STEPS = ${JSON.stringify(tokens.SCALE_STEPS, null, 2)} as const;\n`,
  );

  const tokenSheet = read(root, "packages/tokens/src/tokens.css");
  if (/^@import /m.test(tokenSheet)) throw new Error("tokens.css imports a file the kit lacks");
  files.set(
    "tokens.css",
    `/* Novogent's design tokens, copied from packages/tokens/src/tokens.css by \`pnpm app-kit\`. */\n${tokenSheet}`,
  );
  const variants = createRequire(join(root, "packages/ui/package.json")).resolve(
    "shadcn/tailwind.css",
  );
  files.set(
    "variants.css",
    '/* Copied by `pnpm app-kit`; see THIRD_PARTY_NOTICES.md "Tailwind variants of the shared controls". */\n' +
      readFileSync(variants, "utf8"),
  );
  files.set("kit.css", kitSheet(root));
  return files;
}

/** The template's manifest with every dependency at the workspace's version. */
export function templateManifest(root) {
  const { catalog } = readWorkspace(root);
  const owners = VERSION_OWNERS.map((path) => JSON.parse(read(root, path)));
  const version = (name) => {
    const owner = owners.find((manifest) =>
      [manifest.dependencies, manifest.devDependencies].some((deps) => deps && name in deps),
    );
    const spec = owner?.dependencies?.[name] ?? owner?.devDependencies?.[name];
    if (!spec) throw new Error(`no workspace manifest names ${name}`);
    const resolved = spec === "catalog:" ? catalog[name] : spec;
    if (!resolved || resolved.startsWith("workspace:") || resolved.startsWith("catalog:"))
      throw new Error(`${name} has no version an app outside the workspace can install`);
    return resolved;
  };
  const manifest = JSON.parse(read(root, `${TEMPLATE}/package.json`));
  for (const [field, list] of Object.entries(TEMPLATE_DEPENDENCIES))
    manifest[field] = Object.fromEntries(list.toSorted().map((name) => [name, version(name)]));
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/** Whether the lockfile `lock` was made for `manifest`, as `npm ci` asks before it installs. */
export function locks(lock, manifest) {
  if (lock === null) return false;
  const asked = ({ name, dependencies, devDependencies }) => ({
    name,
    dependencies,
    devDependencies,
  });
  const made = JSON.parse(lock).packages?.[""] ?? {};
  return isDeepStrictEqual(asked(made), asked(JSON.parse(manifest)));
}

/**
 * The lockfile of `manifest`, resolved by npm in a folder of its own, because the workspace's npm
 * settings are not an app's. The versions `lock` holds stay where the manifest still allows them.
 */
function resolveLock(manifest, lock) {
  const folder = mkdtempSync(join(tmpdir(), "novogent-app-kit-"));
  try {
    writeFileSync(join(folder, "package.json"), manifest);
    if (lock !== null) writeFileSync(join(folder, LOCK), lock);
    const flags = ["--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"];
    execFileSync("npm", ["install", ...flags, "--registry", REGISTRY], {
      cwd: folder,
      stdio: ["ignore", "ignore", "inherit"],
    });
    return readFileSync(join(folder, LOCK), "utf8");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function listed(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join("/"));
}

async function main(root, check) {
  const files = await kitFiles(root);
  const manifestPath = join(root, TEMPLATE, "package.json");
  const manifest = templateManifest(root);
  const lockPath = join(root, TEMPLATE, LOCK);
  const lock = existsSync(lockPath) ? readFileSync(lockPath, "utf8") : null;
  const kitFolder = join(root, KIT);
  if (check) {
    const stale = [
      ...[...files].flatMap(([path, text]) => {
        const at = join(kitFolder, path);
        return existsSync(at) && readFileSync(at, "utf8") === text ? [] : [`${KIT}/${path}`];
      }),
      ...listed(kitFolder)
        .filter((path) => !files.has(path))
        .map((path) => `${KIT}/${path}`),
      ...(readFileSync(manifestPath, "utf8") === manifest ? [] : [`${TEMPLATE}/package.json`]),
      ...(locks(lock, manifest) ? [] : [`${TEMPLATE}/${LOCK}`]),
    ];
    if (stale.length === 0) {
      console.log(`The app template's kit is current (${files.size} files).`);
      return 0;
    }
    console.error(
      `The app template's kit is out of date; run pnpm app-kit:\n${stale.map((path) => `  ${path}`).join("\n")}`,
    );
    return 1;
  }
  rmSync(kitFolder, { recursive: true, force: true });
  for (const [path, text] of files) {
    const at = join(kitFolder, path);
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, text);
  }
  writeFileSync(manifestPath, manifest);
  if (!locks(lock, manifest)) writeFileSync(lockPath, resolveLock(manifest, lock));
  console.log(`Wrote ${files.size} files to ${KIT} and the template's dependency versions.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
  process.exitCode = await main(root, process.argv.includes("--check"));
}
