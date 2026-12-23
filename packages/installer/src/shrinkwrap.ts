import { parse } from "yaml";
import { z } from "zod";

// The `novogent` package's npm-shrinkwrap.json, written when the package is built: every package its
// server loads, at the version and content hash the repository's own lockfile holds, so an
// installation gets what was reviewed instead of what npm serves that day. npm follows it when it
// runs `npm ci` inside the package; `npm install` of a tarball ignores it.

const names = z.record(z.string(), z.string()).default({});
const limits = z.array(z.string()).optional();
const lockSchema = z.object({
  lockfileVersion: z.literal("9.0"),
  importers: z.record(
    z.string(),
    z.object({
      dependencies: z.record(z.string(), z.object({ version: z.string() })).default({}),
    }),
  ),
  packages: z.record(
    z.string(),
    z.object({
      resolution: z.object({ integrity: z.string().optional(), tarball: z.string().optional() }),
      engines: z.record(z.string(), z.string()).optional(),
      hasBin: z.boolean().default(false),
      cpu: limits,
      os: limits,
      libc: limits,
    }),
  ),
  snapshots: z.record(z.string(), z.object({ dependencies: names, optionalDependencies: names })),
});

export interface PinnedPackage {
  name: string;
  version: string;
  license: string;
  bin: Record<string, string>;
  engines: Record<string, string>;
  dependencies: Record<string, string>;
}

interface Entry {
  name?: string;
  version: string;
  resolved: string;
  integrity: string;
  optional?: true;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  engines?: Record<string, string>;
  bin?: Record<string, string>;
  cpu?: string[];
  os?: string[];
  libc?: string[];
}

/** A lockfile key without the peers it was resolved with, split into its name and version. */
function identity(key: string): { name: string; version: string; id: string } {
  const id = key.replace(/\(.*$/, "");
  const at = id.lastIndexOf("@");
  if (at < 1) throw new Error(`Not a locked package: ${key}`);
  return { name: id.slice(0, at), version: id.slice(at + 1), id };
}

/**
 * The npm shrinkwrap of `manifest`, whose dependencies are those of `importer` in the pnpm lockfile
 * `lockfile`. Packages for every system are in it, since each machine picks its own. Throws on a
 * package the lockfile does not hold with a content hash, or at another version than `manifest`.
 *
 * npm links only the commands the shrinkwrap names, and the server runs one as it starts, while the
 * lockfile says only that a package has some. `binOf` answers them from the package's own manifest,
 * or null for one this machine did not install, which only an optional package may be.
 */
export function shrinkwrap(
  lockfile: string,
  importer: string,
  manifest: PinnedPackage,
  binOf: (name: string, version: string) => string | Record<string, string> | null,
) {
  const lock = lockSchema.parse(parse(lockfile));
  const direct = lock.importers[importer]?.dependencies;
  if (!direct) throw new Error(`The lockfile has no ${importer}`);
  // A dependency is a version, or a whole key when it is another package under this name.
  const keyOf = (name: string, version: string) =>
    /^@?[^@(]+@/.test(version) ? version : `${name}@${version}`;
  const snapshot = (key: string) => {
    const found = lock.snapshots[key];
    if (!found) throw new Error(`The lockfile does not hold ${key}`);
    return found;
  };

  const roots = Object.entries(manifest.dependencies).map(([name, version]) => {
    const locked = direct[name]?.version;
    if (!locked || identity(keyOf(name, locked)).version !== version)
      throw new Error(`The lockfile does not hold ${name} ${version} for ${importer}`);
    return { name, key: keyOf(name, locked) };
  });

  // What an installation cannot do without; anything else may fail to install on a machine.
  const required = new Set<string>();
  const walk = (key: string) => {
    if (required.has(key)) return;
    required.add(key);
    for (const [name, version] of Object.entries(snapshot(key).dependencies))
      walk(keyOf(name, version));
  };
  for (const { key } of roots) walk(key);
  const requiredIds = new Set([...required].map((key) => identity(key).id));

  const packages = new Map<string, Entry>();
  const pending: { path: string; key: string }[] = [];
  const seen = new Set<string>();
  const place = (path: string, name: string, key: string) => {
    const at = `${path}node_modules/${name}`;
    const { name: real, version, id } = identity(key);
    const held = lock.packages[id];
    if (!held?.resolution.integrity) throw new Error(`The lockfile has no content hash for ${id}`);
    const { resolution, engines, cpu, os, libc } = held;
    const bin = held.hasBin ? binOf(real, version) : null;
    if (held.hasBin && !bin && requiredIds.has(id))
      throw new Error(`The commands of ${id} are not known; install the workspace first`);
    const file = `${real.split("/").at(-1)}-${version}.tgz`;
    packages.set(at, {
      ...(real === name ? {} : { name: real }),
      version,
      resolved: resolution.tarball ?? `https://registry.npmjs.org/${real}/-/${file}`,
      integrity: held.resolution.integrity,
      ...(requiredIds.has(id) ? {} : { optional: true as const }),
      ...(engines ? { engines } : {}),
      ...(bin ? { bin: typeof bin === "string" ? { [real.split("/").at(-1)!]: bin } : bin } : {}),
      ...(cpu ? { cpu } : {}),
      ...(os ? { os } : {}),
      ...(libc ? { libc } : {}),
    });
    pending.push({ path: at, key });
  };
  /** The place Node finds `name` from `path`, walking up its folders, or null. */
  const nearest = (path: string, name: string): string | null => {
    for (let folder = path; ; folder = folder.slice(0, folder.lastIndexOf("/node_modules/"))) {
      const at = `${folder}/node_modules/${name}`;
      if (packages.has(at)) return at;
      if (!folder.includes("/node_modules/")) break;
    }
    return packages.has(`node_modules/${name}`) ? `node_modules/${name}` : null;
  };

  for (const { name, key } of roots) place("", name, key);
  for (let next = pending.shift(); next; next = pending.shift()) {
    const { path, key } = next;
    if (seen.has(`${path} ${key}`)) continue;
    seen.add(`${path} ${key}`);
    const { dependencies, optionalDependencies } = snapshot(key);
    const entry = packages.get(path);
    if (!entry) throw new Error(`${path} was not placed`);
    for (const [kind, wanted] of [
      ["dependencies", dependencies],
      ["optionalDependencies", optionalDependencies],
    ] as const)
      for (const [name, version] of Object.entries(wanted)) {
        const needed = keyOf(name, version);
        const target = identity(needed);
        entry[kind] = { ...entry[kind], [name]: target.version };
        const found = nearest(path, name);
        const held = found && packages.get(found);
        if (!held) place("", name, needed);
        else if (held.version !== target.version || (held.name ?? name) !== target.name)
          place(`${path}/`, name, needed);
        else pending.push({ path: found, key: needed });
      }
  }

  const { name, version, license, bin, engines, dependencies } = manifest;
  return {
    name,
    version,
    lockfileVersion: 3,
    requires: true,
    packages: Object.fromEntries<Entry | PinnedPackage>([
      ["", { name, version, license, dependencies, bin, engines }],
      ...[...packages].sort(([a], [b]) => (a < b ? -1 : 1)),
    ]),
  };
}
