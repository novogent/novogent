/**
 * JavaScript weight of the web app's production build, per route, read from
 * an existing `apps/web/dist`. It never builds: `pnpm perf:check` reports a
 * missing build instead.
 *
 * The web app is a Vite single-page app whose router plugin splits each
 * route's component into its own chunk: the route file's
 * `createFileRoute("<id>")({ component: lazy(() => import("./chunk.js")) })`
 * survives minification as a call on the route id whose options object holds
 * the dynamic import. The module scripts `index.html` loads and their static
 * imports are the shell every first visit pays; a route adds the chunks its
 * own and its layouts' options import, with their static imports. The entry
 * loads one language's catalog before the first paint, and the build names
 * each catalog chunk `catalog-<language>`, so the shell counts the heaviest.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix, relative, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import ts from "typescript";

import { type Ceiling, routeJsCeiling, type SurfaceBudget } from "./budgets.ts";
import { matchesPattern } from "./coverage.ts";
import { type RouteTree, routeChain } from "./route-tree.ts";

/** The chunk graph of a build, keyed by path relative to the build directory. */
export interface ChunkGraph {
  /** The module scripts `index.html` loads, in order. */
  readonly entries: readonly string[];
  /** Static imports of each chunk. */
  readonly imports: ReadonlyMap<string, readonly string[]>;
  /** Each route id the build defines, with the chunks its options import on demand. */
  readonly routes: ReadonlyMap<string, readonly string[]>;
}

function* scriptFiles(directory: string): Generator<string> {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* scriptFiles(path);
    else if (/\.m?js$/.test(entry.name)) yield path;
  }
}

const literalText = (node: ts.Node | undefined): string | undefined =>
  node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
    ? node.text
    : undefined;

const isDynamicImport = (node: ts.Node): node is ts.CallExpression =>
  ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword;

/** Static imports, and route definitions with their dynamic imports, of one chunk's source. */
export function parseChunk(
  source: string,
  file: string,
): { imports: string[]; routes: Map<string, string[]> } {
  const sourceFile = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.JS,
  );
  const resolveFrom = (specifier: string) =>
    specifier.startsWith(".")
      ? posix.normalize(posix.join(posix.dirname(file), specifier))
      : undefined;
  const imports: string[] = [];
  const routes = new Map<string, string[]>();
  const dynamicImports = (node: ts.Node): string[] => {
    const found: string[] = [];
    const visit = (child: ts.Node): void => {
      if (isDynamicImport(child)) {
        const target = resolveFrom(literalText(child.arguments[0]) ?? "");
        if (target) found.push(target);
      }
      ts.forEachChild(child, visit);
    };
    visit(node);
    return found;
  };
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const target = resolveFrom(literalText(node.moduleSpecifier) ?? "");
      if (target) imports.push(target);
    }
    // `createFileRoute("<id>")({ ...options })`, whatever the minifier named it.
    if (
      ts.isCallExpression(node) &&
      ts.isCallExpression(node.expression) &&
      node.expression.arguments.length === 1 &&
      node.arguments.length > 0 &&
      node.arguments.every((argument) => ts.isObjectLiteralExpression(argument))
    ) {
      const id = literalText(node.expression.arguments[0]);
      if (id?.startsWith("/")) routes.set(id, [...(routes.get(id) ?? []), ...dynamicImports(node)]);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return { imports, routes };
}

/** The chunk graph of a build directory, or undefined when it holds no build. */
export function readChunkGraph(distDir: string): ChunkGraph | undefined {
  const html = resolve(distDir, "index.html");
  if (!existsSync(html)) return undefined;
  const entries = [
    ...readFileSync(html, "utf8").matchAll(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/g),
  ].map((match) => match[1]!.replace(/^\/+/, ""));
  if (entries.length === 0)
    throw new Error(`${html} loads no module script; not a Vite build of the web app`);
  const imports = new Map<string, string[]>();
  const routes = new Map<string, string[]>();
  for (const path of scriptFiles(distDir)) {
    const file = relative(distDir, path).split("\\").join("/");
    const parsed = parseChunk(readFileSync(path, "utf8"), file);
    imports.set(file, parsed.imports);
    for (const [id, lazy] of parsed.routes) routes.set(id, [...(routes.get(id) ?? []), ...lazy]);
  }
  return { entries, imports, routes };
}

/** Every chunk `roots` load before they run: themselves and their static imports, transitively. */
export function staticClosure(graph: ChunkGraph, roots: Iterable<string>): string[] {
  const seen = new Set<string>();
  const pending = [...roots];
  while (pending.length > 0) {
    const file = pending.pop()!;
    if (seen.has(file)) continue;
    const imports = graph.imports.get(file);
    if (!imports)
      throw new Error(
        `the build references ${file}, which it does not contain; it is from different builds`,
      );
    seen.add(file);
    pending.push(...imports);
  }
  return [...seen].sort();
}

const CATALOG_CHUNK =
  /(?:^|\/)catalog-([a-z]{2,3}(?:-(?:[A-Z]{2}|[A-Z][a-z]{3})(?=-))?)-[^/]+\.js$/;

/**
 * The chunks the heaviest language catalog adds over `shell`. A build without catalog chunks is
 * refused: the startup still loads one, and the shell would be weighed without it.
 */
function heaviestCatalog(
  graph: ChunkGraph,
  shell: ReadonlySet<string>,
  gzipBytes: (file: string) => number,
): string[] {
  const byLanguage = new Map<string, string[]>();
  for (const file of graph.imports.keys()) {
    const language = CATALOG_CHUNK.exec(file)?.[1];
    if (language) byLanguage.set(language, [...(byLanguage.get(language) ?? []), file]);
  }
  if (byLanguage.size === 0)
    throw new Error(
      "the build holds no catalog-<language> chunk: apps/web/vite.config.ts no longer names the language catalogs, so the shell cannot be weighed with the catalog it loads",
    );
  const added = [...byLanguage.values()].map((files) =>
    staticClosure(graph, files).filter((file) => !shell.has(file)),
  );
  const weight = (files: readonly string[]) => files.reduce((sum, f) => sum + gzipBytes(f), 0);
  return added.reduce((heaviest, files) => (weight(files) > weight(heaviest) ? files : heaviest));
}

export interface ChunkSize {
  readonly file: string;
  readonly bytes: number;
  readonly gzipBytes: number;
}

export interface WeightCheck {
  readonly label: string;
  readonly gzipBytes: number;
  readonly bytes: number;
  readonly files: readonly ChunkSize[];
  readonly ceiling: Ceiling;
}

export interface BundleReport {
  readonly distDir: string;
  readonly builtAt: string;
  readonly shell: WeightCheck;
  readonly routes: readonly WeightCheck[];
}

/**
 * Measures the shell and every covered destination of a surface against its
 * byte ceilings. Returns undefined when the app has no build output, and fails
 * when the build lacks a route the route tree has: the build is older than the
 * source, or the router plugin's output changed shape.
 */
export function measureBundle(
  repository: string,
  surface: SurfaceBudget,
  tree: RouteTree,
): BundleReport | undefined {
  const distDir = resolve(repository, surface.app, "dist");
  const graph = readChunkGraph(distDir);
  if (!graph) return undefined;
  const ids = tree.routes.map((route) => route.id);
  const missing = ids.filter((id) => id !== "__root__" && !graph.routes.has(id));
  if (missing.length > 0)
    throw new Error(
      `${surface.app}/dist defines no route ${missing.join(", ")}: the build is older than the route tree (rebuild with pnpm --filter ${posix.basename(surface.app)} build), or the router plugin's output no longer matches tooling/e2e/src/perf/bundle.ts`,
    );
  const sizes = new Map<string, ChunkSize>();
  const sizeOf = (file: string): ChunkSize => {
    const known = sizes.get(file);
    if (known) return known;
    const content = readFileSync(resolve(distDir, file));
    const size = { file, bytes: content.byteLength, gzipBytes: gzipSync(content).byteLength };
    sizes.set(file, size);
    return size;
  };
  const weigh = (label: string, files: readonly string[], ceiling: Ceiling): WeightCheck => {
    const measured = files.map(sizeOf);
    return {
      label,
      files: measured,
      bytes: measured.reduce((sum, file) => sum + file.bytes, 0),
      gzipBytes: measured.reduce((sum, file) => sum + file.gzipBytes, 0),
      ceiling,
    };
  };
  const shell = new Set(staticClosure(graph, graph.entries));
  for (const file of heaviestCatalog(graph, shell, (file) => sizeOf(file).gzipBytes))
    shell.add(file);
  const routes: WeightCheck[] = [];
  for (const family of surface.families) {
    for (const route of tree.routes) {
      const to = route.to;
      if (to === undefined || !family.routes.some((pattern) => matchesPattern(pattern, to)))
        continue;
      const lazy = routeChain(route.id, ids).flatMap((id) => graph.routes.get(id) ?? []);
      const added = staticClosure(graph, lazy).filter((file) => !shell.has(file));
      routes.push(weigh(`${family.id} ${to}`, added, routeJsCeiling(surface, family)));
    }
  }
  return {
    distDir,
    builtAt: statSync(resolve(distDir, "index.html")).mtime.toISOString(),
    shell: weigh("shell", [...shell], surface.shellJs),
    routes,
  };
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

/** One line per weight over its ceiling, with the measured value, the ceiling and its criterion. */
export function describeBreaches(surface: string, report: BundleReport): string[] {
  return [report.shell, ...report.routes]
    .filter((check) => check.gzipBytes > check.ceiling.max)
    .map((check) => {
      const largest = [...check.files]
        .sort((a, b) => b.gzipBytes - a.gzipBytes)
        .slice(0, 3)
        .map((file) => `${file.file} ${kb(file.gzipBytes)}`)
        .join(", ");
      return `${surface} ${check.label}: ${kb(check.gzipBytes)} gzipped JavaScript > ceiling ${kb(check.ceiling.max)} (${check.ceiling.criterion}); largest: ${largest}`;
    });
}

/** One line per weight, for the run log. */
export function describeWeights(surface: string, report: BundleReport): string[] {
  return [report.shell, ...report.routes].map(
    (check) => `${surface} ${check.label}: ${kb(check.gzipBytes)} of ${kb(check.ceiling.max)}`,
  );
}
