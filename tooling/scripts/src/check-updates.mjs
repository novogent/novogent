/**
 * `pnpm check-updates`: compare the workspace catalog and every manifest's
 * non-catalog dependency with the newest release on the public npm registry.
 * Read-only; it reports, and the catalog stays the place a version changes
 * (AGENTS.md "Prefer existing dependencies").
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { readManifests, readWorkspace } from "./workspace.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const registry = "https://registry.npmjs.org";
const concurrency = 15;
const unknown = "??";

/** A catalog entry may be a range (`~58.0.1`) or a prerelease (`1.0.0-rc.5`), so each part is read up to its first non-digit. */
export const parseVersion = (version) => {
  const parts = version
    .replace(/^[\^~>=<v\s]+/, "")
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
};

export const classifyUpdate = (current, latest) => {
  if (latest === unknown || current === unknown) return "unknown";
  const [cMajor, cMinor, cPatch] = parseVersion(current);
  const [lMajor, lMinor, lPatch] = parseVersion(latest);
  if (cMajor === lMajor && cMinor === lMinor && cPatch === lPatch) return "up-to-date";
  // A pin ahead of the `latest` tag, such as a prerelease of the next major, is not outdated.
  if (lMajor !== cMajor) return lMajor > cMajor ? "major" : "up-to-date";
  if (lMinor !== cMinor) return lMinor > cMinor ? "minor" : "up-to-date";
  return lPatch > cPatch ? "patch" : "up-to-date";
};

/** The catalogs `overrides` points at: floors for transitive packages inside one release line. */
export const overrideCatalogs = (overrides = {}) =>
  new Set(
    Object.values(overrides)
      .filter((spec) => typeof spec === "string" && spec.startsWith("catalog:"))
      .map((spec) => spec.slice("catalog:".length))
      .filter(Boolean),
  );

/** Every pin to compare: catalog entries first, then manifest entries outside the catalog. */
export function collectPins(root, { catalogOnly = false } = {}) {
  const { catalog, catalogs, overrides } = readWorkspace(root);
  const floors = overrideCatalogs(overrides);
  const pins = Object.entries(catalog).map(([name, version]) => ({
    name,
    version: String(version),
    source: "catalog",
    inLine: false,
  }));
  for (const [catalogName, entries] of Object.entries(catalogs))
    for (const [name, version] of Object.entries(entries ?? {}))
      pins.push({
        name,
        version: String(version),
        source: `catalog:${catalogName}`,
        inLine: floors.has(catalogName),
      });
  if (catalogOnly) return pins;
  const known = new Set(pins.map((pin) => pin.name));
  for (const { path, manifest } of readManifests(root)) {
    const entries = {
      ...manifest.peerDependencies,
      ...manifest.devDependencies,
      ...manifest.dependencies,
    };
    for (const [name, spec] of Object.entries(entries)) {
      if (
        known.has(name) ||
        typeof spec !== "string" ||
        spec.startsWith("workspace:") ||
        spec.startsWith("catalog:") ||
        // A peer floor or wildcard admits the latest release already.
        spec === "*" ||
        spec.startsWith(">=")
      )
        continue;
      known.add(name);
      pins.push({
        name,
        version: spec.replace(/^[\^~>=<]+/, ""),
        source: manifest.name ?? path,
        inLine: false,
      });
    }
  }
  return pins;
}

const registryPath = (name) =>
  name.startsWith("@") ? `@${encodeURIComponent(name.slice(1))}` : encodeURIComponent(name);

/** The newest stable release of the pin's own line: its major, or its minor while the major is 0. */
async function latestInLine(name, current, fetchImpl) {
  try {
    const response = await fetchImpl(`${registry}/${registryPath(name)}`, {
      headers: { Accept: "application/vnd.npm.install-v1+json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return unknown;
    const data = await response.json();
    const [major, minor] = parseVersion(current);
    const line = Object.keys(data.versions ?? {})
      .filter((version) => /^\d+\.\d+\.\d+$/.test(version))
      .map((version) => ({ version, parts: parseVersion(version) }))
      .filter(({ parts }) => parts[0] === major && (major > 0 || parts[1] === minor))
      .sort((a, b) => a.parts[1] - b.parts[1] || a.parts[2] - b.parts[2]);
    return line.at(-1)?.version ?? unknown;
  } catch {
    return unknown;
  }
}

async function latest(name, fetchImpl) {
  try {
    const response = await fetchImpl(`${registry}/${registryPath(name)}/latest`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return unknown;
    const data = await response.json();
    return typeof data?.version === "string" ? data.version : unknown;
  } catch {
    return unknown;
  }
}

/** Resolve each pin's comparison release, `concurrency` registry reads at a time. */
export async function checkUpdates(pins, fetchImpl = globalThis.fetch) {
  const entries = [];
  for (let index = 0; index < pins.length; index += concurrency)
    entries.push(
      ...(await Promise.all(
        pins.slice(index, index + concurrency).map(async (pin) => {
          const release = pin.inLine
            ? await latestInLine(pin.name, pin.version, fetchImpl)
            : await latest(pin.name, fetchImpl);
          return {
            name: pin.name,
            current: pin.version,
            latest: release,
            source: pin.source,
            type: classifyUpdate(pin.version, release),
          };
        }),
      )),
    );
  return entries;
}

const order = { major: 0, minor: 1, patch: 2, unknown: 3, "up-to-date": 4 };

export function renderTable(entries) {
  const outdated = entries
    .filter((entry) => entry.type !== "up-to-date")
    .sort((a, b) => order[a.type] - order[b.type] || a.name.localeCompare(b.name));
  if (outdated.length === 0) return `All ${entries.length} packages are up to date.`;
  const width = (key, minimum) =>
    Math.max(minimum, ...outdated.map((entry) => String(entry[key]).length));
  const columns = [
    ["name", "Package", width("name", 7)],
    ["current", "Current", width("current", 7)],
    ["latest", "Latest", width("latest", 6)],
    ["source", "Source", width("source", 6)],
  ];
  const row = (values) =>
    `  ${columns.map(([, , size], index) => values[index].padEnd(size)).join("  ")}`;
  const count = (type) => outdated.filter((entry) => entry.type === type).length;
  return [
    `Outdated packages (${outdated.length}/${entries.length})`,
    "",
    `${row(columns.map(([, label]) => label))}  Type`,
    ...outdated.map(
      (entry) =>
        `${row([entry.name, entry.current, entry.latest, entry.source])}  ${entry.type === "unknown" ? "??" : entry.type.toUpperCase()}`,
    ),
    "",
    `  ${count("major")} major  ${count("minor")} minor  ${count("patch")} patch  ${entries.length - outdated.length} up to date`,
  ].join("\n");
}

async function main(args) {
  let catalogOnly = false;
  let json = false;
  let root = repository;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--catalog-only") catalogOnly = true;
    else if (argument === "--json") json = true;
    else if (argument === "--root" && args[index + 1]) root = resolve(args[(index += 1)]);
    else if (argument === "--help" && args.length === 1) {
      process.stdout.write(
        "Usage: pnpm check-updates [--catalog-only] [--json] [--root PATH]\nLists catalog and manifest dependencies behind their latest npm registry release (read-only; reads public registry metadata).\n",
      );
      return;
    } else throw new Error(`Unknown or incomplete option: ${argument}`);
  }
  const pins = collectPins(root, { catalogOnly });
  // Progress goes to stderr so `--json` leaves stdout parseable.
  process.stderr.write(`Checking ${pins.length} packages against ${registry}\n`);
  const entries = await checkUpdates(pins);
  process.stdout.write(
    json
      ? `${JSON.stringify(
          entries.filter((entry) => entry.type !== "up-to-date"),
          null,
          2,
        )}\n`
      : `${renderTable(entries)}\n`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
