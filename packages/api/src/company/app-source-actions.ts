import { realpath } from "node:fs/promises";
import { join } from "node:path";

import { appBackends, folder, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { AppRefused } from "../apps/refusal";
import {
  APP_BACKEND_LIMITS,
  APP_BUILD_LIMITS,
  APP_MANIFEST,
  APP_MANIFEST_MAX,
  appFolderSchema,
  appManifestSchema,
} from "../schemas/apps";
import { profileNameSchema } from "../schemas/bots";
import { isFolderPath } from "../schemas/folder-path";
import { jsonSchemaProblem } from "../schemas/views";

const SKIPPED = /\.map$/i;
const SKIPPED_BACKEND = /(?:^|\/)__pycache__\/|\.py[co]$/i;
const RESERVED_BACKEND = /^(?:manifest\.json|novogent_entry\.py)(?:\/|$)/i;

/** Every name becomes a file key, and server files also reach the main host's filesystem. */
function safePath(path: string): boolean {
  return (
    isFolderPath(path) &&
    !path.includes(":") &&
    path
      .split("/")
      .every(
        (part) =>
          part !== "" &&
          !part.startsWith(".") &&
          part !== "__proto__" &&
          !/[. ]$/.test(part) &&
          !/\p{Cc}/u.test(part),
      )
  );
}

export const appSourceAction = z.strictObject({
  op: z.literal("pack"),
  folder: appFolderSchema.refine(safePath),
});
export type AppSourceAction = z.infer<typeof appSourceAction>;

/** A server folder nested in the build would make its code part of the public site. */
function separateFolders(build: string, backend: string) {
  const site = build.normalize().toLowerCase();
  const server = backend.normalize().toLowerCase();
  return safePath(backend) && server !== site && !server.startsWith(`${site}/`);
}

const manifestSchema = appManifestSchema.refine(
  (manifest) =>
    Buffer.byteLength(JSON.stringify(manifest)) <= APP_MANIFEST_MAX &&
    safePath(manifest.build) &&
    (!manifest.backend || separateFolders(manifest.build, manifest.backend)) &&
    Object.values(manifest.collections).every(
      ({ schema }) => !schema || !jsonSchemaProblem(schema),
    ),
);

function packedFiles(limits: folder.TreeLimits, skipped: RegExp) {
  const file = z.strictObject({
    path: z.string().refine((path) => safePath(path) && !skipped.test(path)),
    base64: z.string().max(4 * Math.ceil(limits.fileBytes / 3)),
  });
  return z
    .array(file)
    .max(limits.files)
    .refine((files) => {
      let total = 0;
      let previous = "";
      const names = new Set<string>();
      for (const { path, base64 } of files) {
        const key = path.normalize().toLowerCase();
        if (path <= previous || names.has(key)) return false;
        names.add(key);
        previous = path;
        const size = Buffer.byteLength(base64, "base64");
        total += size;
        if (size > limits.fileBytes || total > limits.totalBytes) return false;
        if (Buffer.from(base64, "base64").toString("base64") !== base64) return false;
      }
      // A file cannot also be a directory, even on a case-insensitive host.
      for (const key of names) {
        for (let slash = key.indexOf("/"); slash >= 0; slash = key.indexOf("/", slash + 1)) {
          if (names.has(key.slice(0, slash))) return false;
        }
      }
      return true;
    });
}

// Only fixed codes and known field names cross the connection on a refusal.
const reasonSchema = z.enum([
  "missingManifest",
  "largeManifest",
  "invalidManifest",
  "missingBuild",
  "largeBuild",
  "missingIndex",
  "missingBackend",
  "largeBackend",
  "missingEntry",
  "reserved",
  "invalidSource",
  "unavailable",
]);
const field = z.union([
  appManifestSchema.keyof(),
  z.string().regex(/^pages\.[0-9]\.(?:path|title)$/),
]);
const messages: Record<z.infer<typeof reasonSchema>, string> = {
  missingManifest: `The app folder has no ${APP_MANIFEST}. Write one first.`,
  largeManifest: `${APP_MANIFEST} exceeds ${APP_MANIFEST_MAX / 1024} KB.`,
  invalidManifest: `${APP_MANIFEST}: check the JSON and the manifest fields.`,
  missingBuild: "The build folder does not exist. Build the app first.",
  largeBuild: limitMessage("The build", APP_BUILD_LIMITS),
  missingIndex: "The build has no index.html. Build the app first.",
  missingBackend: "The server folder named in the manifest does not exist.",
  largeBackend: limitMessage("The server part", APP_BACKEND_LIMITS),
  missingEntry: `The server part needs ${appBackends.APP_BACKEND_ENTRY} to define its router.`,
  reserved: "Novogent writes manifest.json and novogent_entry.py. Rename these server files.",
  invalidSource: "The app needs regular files inside the working folder.",
  unavailable: "The working folder is unavailable.",
};

function limitMessage(part: string, limits: folder.TreeLimits) {
  return `${part} may hold ${limits.files} files, ${limits.fileBytes / 1024 / 1024} MB a file and ${limits.totalBytes / 1024 / 1024} MB in all.`;
}

function sourceProblem({
  manifest,
  built,
  server,
}: {
  manifest: { backend?: string };
  built: { path: string }[];
  server: { path: string }[];
}): z.infer<typeof reasonSchema> | null {
  if (!built.some((file) => file.path === "index.html")) return "missingIndex";
  if (!manifest.backend) return server.length ? "invalidSource" : null;
  if (!server.some((file) => file.path === appBackends.APP_BACKEND_ENTRY)) return "missingEntry";
  return server.some((file) => RESERVED_BACKEND.test(file.path)) ? "reserved" : null;
}

export const appSourceResult = z.discriminatedUnion("ok", [
  z.strictObject({
    op: z.literal("pack"),
    ok: z.literal(false),
    reason: reasonSchema,
    field: field.optional(),
  }),
  z
    .strictObject({
      op: z.literal("pack"),
      ok: z.literal(true),
      manifest: manifestSchema,
      built: packedFiles(APP_BUILD_LIMITS, SKIPPED),
      server: packedFiles(APP_BACKEND_LIMITS, SKIPPED_BACKEND),
    })
    .refine((source) => sourceProblem(source) === null),
]);
export type AppSourceResult = z.infer<typeof appSourceResult>;

const refused = (reason: z.infer<typeof reasonSchema>): AppSourceResult => ({
  op: "pack",
  ok: false,
  reason,
});

/** The folder reader can follow links inside the workspace. An archive carries regular files only. */
async function direct(root: string, path: string) {
  const expected = join(root, path);
  if ((await realpath(expected)) !== expected) throw new folder.FolderRefused("outside");
}

async function packTree(
  hub: HermesHub,
  root: string,
  path: string,
  limits: folder.TreeLimits,
  skip: RegExp,
) {
  const files = await folder.readTree(hub.api, path, limits);
  await direct(root, path);
  const packed = [];
  for (const file of files) {
    if (skip.test(file.path)) continue;
    await direct(root, `${path}/${file.path}`);
    packed.push({ path: file.path, base64: file.bytes.toString("base64") });
  }
  return packed.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** The verified profile selects the installation. All its profiles share the working folder. */
export async function executeAppSource(
  hub: HermesHub,
  profile: string,
  action: AppSourceAction,
): Promise<AppSourceResult> {
  const request = appSourceAction.safeParse(action);
  if (!request.success || !profileNameSchema.safeParse(profile).success)
    return refused("invalidSource");
  const source = request.data.folder;
  const path = `${source}/${APP_MANIFEST}`;
  let part: "Manifest" | "Build" | "Backend" = "Manifest";
  try {
    if (!hub.api.filesRoot) return refused("unavailable");
    const bytes = await folder.readSmall(hub.api, path, APP_MANIFEST_MAX);
    const root = await realpath(hub.api.filesRoot);
    await direct(root, path);
    if (bytes.length > APP_MANIFEST_MAX) return refused("largeManifest");
    let json: unknown;
    try {
      json = JSON.parse(bytes.toString("utf8"));
    } catch {
      return refused("invalidManifest");
    }
    const parsed = manifestSchema.safeParse(json);
    if (!parsed.success) {
      const location = field.safeParse(parsed.error.issues[0]?.path.join("."));
      return { op: "pack", ok: false, reason: "invalidManifest", field: location.data };
    }
    const manifest = parsed.data;
    part = "Build";
    const built = await packTree(
      hub,
      root,
      `${source}/${manifest.build}`,
      APP_BUILD_LIMITS,
      SKIPPED,
    );
    part = "Backend";
    const server = manifest.backend
      ? await packTree(
          hub,
          root,
          `${source}/${manifest.backend}`,
          APP_BACKEND_LIMITS,
          SKIPPED_BACKEND,
        )
      : [];
    const archive = { op: "pack", ok: true, manifest, built, server };
    const result = appSourceResult.safeParse(archive);
    return result.success ? result.data : refused(sourceProblem(archive) ?? "invalidSource");
  } catch (error) {
    if (error instanceof folder.FolderUnavailable) return refused("unavailable");
    if (error instanceof folder.FolderRefused) {
      if (error.reason === "missing") return refused(`missing${part}`);
      if (error.reason === "too-large") return refused(`large${part}`);
    }
    return refused("invalidSource");
  }
}

/** Recheck the whole reply before deriving stored files or installing a server part. */
export function unpackSource(result: unknown) {
  const parsed = appSourceResult.safeParse(result);
  if (!parsed.success) throw new AppRefused(messages.invalidSource);
  const source = parsed.data;
  if (!source.ok) {
    const message =
      source.reason === "invalidManifest" && source.field
        ? `${APP_MANIFEST}: check ${source.field}.`
        : messages[source.reason];
    throw new AppRefused(message);
  }
  const unpack = ({ path, base64 }: { path: string; base64: string }): folder.TreeFile => ({
    path,
    bytes: Buffer.from(base64, "base64"),
  });
  return {
    manifest: source.manifest,
    built: source.built.map(unpack),
    server: source.server.map(unpack),
  };
}
