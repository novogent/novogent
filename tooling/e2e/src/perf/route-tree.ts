/**
 * Reads the web app's routes from the TanStack route tree its router is
 * generated from (`routeTree.gen.ts`), so budgets are checked against the
 * routes that exist rather than a list kept by hand.
 */

import { readFileSync } from "node:fs";
import ts from "typescript";

/** One route of the generated tree, joined across its key spaces. */
export interface TreeRoute {
  /** The route constant in the generated file, such as `AuthBotsBotIdRoute`. */
  readonly name: string;
  /** Route id, the string the route file passes to `createFileRoute`. */
  readonly id: string;
  /** Destination path, absent for a layout that only wraps other routes. */
  readonly to?: string;
}

export interface RouteTree {
  readonly routes: readonly TreeRoute[];
  /** Every navigable destination, in the generator's order. */
  readonly destinations: readonly string[];
}

/** Reads `FileRoutesById` and `FileRoutesByTo` from a generated route tree file. */
export function readRouteTree(file: string): RouteTree {
  return parseRouteTree(readFileSync(file, "utf8"), file);
}

export function parseRouteTree(source: string, fileName: string): RouteTree {
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.TS,
  );
  const byId = routeKeys(sourceFile, "FileRoutesById");
  const byTo = routeKeys(sourceFile, "FileRoutesByTo");
  const toByName = new Map<string, string>();
  for (const [to, name] of byTo) toByName.set(name, to);
  const routes = [...byId].map(([id, name]): TreeRoute => {
    const to = toByName.get(name);
    return to === undefined ? { name, id } : { name, id, to };
  });
  const known = new Set(byId.values());
  for (const [to, name] of byTo)
    if (!known.has(name))
      throw new Error(
        `${fileName}: destination ${to} names ${name}, which FileRoutesById does not list; the route generator's output changed shape`,
      );
  return { routes, destinations: [...byTo.keys()] };
}

/** The `'key': typeof RouteConst` pairs of one generated interface. */
function routeKeys(sourceFile: ts.SourceFile, interfaceName: string): Map<string, string> {
  const declaration = sourceFile.statements.find(
    (statement): statement is ts.InterfaceDeclaration =>
      ts.isInterfaceDeclaration(statement) && statement.name.text === interfaceName,
  );
  if (!declaration)
    throw new Error(
      `${sourceFile.fileName}: no ${interfaceName} interface; is this a TanStack routeTree.gen.ts?`,
    );
  const keys = new Map<string, string>();
  for (const member of declaration.members) {
    if (!ts.isPropertySignature(member) || !member.type) continue;
    const key =
      ts.isStringLiteral(member.name) || ts.isIdentifier(member.name)
        ? member.name.text
        : undefined;
    if (
      key === undefined ||
      !ts.isTypeQueryNode(member.type) ||
      !ts.isIdentifier(member.type.exprName)
    )
      throw new Error(
        `${sourceFile.fileName}: ${interfaceName} has a member that is not \`'path': typeof Route\`; the route generator's output changed shape`,
      );
    keys.set(key, member.type.exprName.text);
  }
  return keys;
}

/**
 * Route ids whose code loads with `id`: its non-root ancestors and itself. A
 * child id extends its parent's id by whole segments, layouts included; an id
 * ending in `/` is an index route, which has no children.
 */
export function routeChain(id: string, ids: readonly string[]): string[] {
  return ids.filter(
    (candidate) =>
      candidate !== "__root__" &&
      (candidate === id || (!candidate.endsWith("/") && id.startsWith(`${candidate}/`))),
  );
}
