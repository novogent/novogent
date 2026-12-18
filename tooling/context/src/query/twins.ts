import ts from "typescript";

import { readRepoFile } from "../index/paths";
import type { ContextIndex } from "../index/types";
import { isTestPath } from "./queries";

/** One exported declaration taking part in a twin group. */
export interface TwinDefinition {
  unit: string;
  file: string;
  line: number;
  tokens: number;
}

/** Exports of one name in several units whose bodies are near-identical. */
export interface TwinGroup {
  name: string;
  definitions: TwinDefinition[];
  /** Lowest pairwise similarity inside the group, 0..1. */
  similarity: number;
  /** Every body is shorter than the exact-clone gate's 70-token minimum, so `pnpm dupes:check` cannot see it. */
  belowCloneGate: boolean;
}

export interface TwinOptions {
  /** Minimum token-shingle similarity for two bodies to count as twins; default 0.8. */
  similarity?: number;
}

// Mirrors `minTokens` in tooling/scripts/src/check-dupes.mjs.
const CLONE_GATE_TOKENS = 70;
const SHINGLE = 3;

/** Code tokens of a span, comments and whitespace dropped. */
const tokensOf = (text: string): string[] => {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.JSX, text);
  const tokens: string[] = [];
  for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan())
    tokens.push(scanner.getTokenText());
  return tokens;
};

const shinglesOf = (tokens: string[]): Set<string> => {
  const shingles = new Set<string>();
  for (let index = 0; index + SHINGLE <= tokens.length; index++)
    shingles.add(tokens.slice(index, index + SHINGLE).join(" "));
  return shingles;
};

const jaccard = (a: Set<string>, b: Set<string>): number => {
  let shared = 0;
  for (const shingle of a) if (b.has(shingle)) shared += 1;
  const union = a.size + b.size - shared;
  return union ? shared / union : 1;
};

const VALUE_KINDS = new Set(["const", "function", "class", "enum"]);

/** `export const LIMIT = 1_000;`: tuning values coincide without being one concept. String constants are kept. */
const isNumericConstant = (tokens: string[]): boolean => {
  const value = tokens.slice(tokens.indexOf("=") + 1).filter((token) => token !== ";");
  return value.length === 1 && /^[\d_.]+$/.test(value[0] ?? "");
};

/**
 * Exported values that share a name across workspace units and whose bodies
 * are near-identical: one concept defined twice, usually below the size the
 * exact-clone gate sees. Pairing by name keeps the comparison to plausible
 * copies; a renamed copy is left to `pnpm dupes`. `default` exports are
 * skipped, being a registry slot rather than a concept name.
 */
export const findTwins = (index: ContextIndex, options: TwinOptions = {}): TwinGroup[] => {
  const threshold = options.similarity ?? 0.8;
  const byName = new Map<string, { unit: string; file: string; line: number; endLine: number }[]>();
  for (const record of Object.values(index.files)) {
    if (!record.unit || isTestPath(record.path)) continue;
    if (/\.generated\.|routeTree\.gen\.ts$/.test(record.path)) continue;
    const imported = new Set(
      record.imports.flatMap((entry) => [
        ...entry.names.map((name) => name.local),
        ...(entry.default ? [entry.default] : []),
        ...(entry.namespace ? [entry.namespace] : []),
      ]),
    );
    // Identical text over a file-local value (`defineEnv({ ...envConfig })`) means something different per file.
    const readsLocal = new Set(
      record.calls
        .filter((call) => !call.dynamic && !imported.has(call.to))
        .map((call) => call.from),
    );
    for (const entry of record.exports) {
      if (!VALUE_KINDS.has(entry.kind) || entry.name === "default") continue;
      if (readsLocal.has(entry.name)) continue;
      const list = byName.get(entry.name) ?? [];
      list.push({
        unit: record.unit,
        file: record.path,
        line: entry.line,
        endLine: entry.endLine,
      });
      byName.set(entry.name, list);
    }
  }

  const sources = new Map<string, string[]>();
  const linesOf = (file: string): string[] => {
    let lines = sources.get(file);
    if (!lines) {
      lines = readRepoFile(file).split("\n");
      sources.set(file, lines);
    }
    return lines;
  };

  const groups: TwinGroup[] = [];
  for (const [name, found] of byName) {
    if (new Set(found.map((entry) => entry.unit)).size < 2) continue;
    const bodies = found
      .map((entry) => {
        const tokens = tokensOf(
          linesOf(entry.file)
            .slice(entry.line - 1, entry.endLine)
            .join("\n"),
        );
        return { ...entry, tokens, shingles: shinglesOf(tokens) };
      })
      .filter((body) => !isNumericConstant(body.tokens));
    if (new Set(bodies.map((body) => body.unit)).size < 2) continue;
    // Link definitions in different units above the threshold; each component is one group.
    const parent = bodies.map((_, position) => position);
    const root = (position: number): number => {
      let current = position;
      while (parent[current] !== current) current = parent[current] ?? current;
      return current;
    };
    const links: { left: number; similarity: number }[] = [];
    for (let left = 0; left < bodies.length; left++)
      for (let right = left + 1; right < bodies.length; right++) {
        const a = bodies[left];
        const b = bodies[right];
        if (!a || !b || a.unit === b.unit) continue;
        const similarity = jaccard(a.shingles, b.shingles);
        if (similarity < threshold) continue;
        parent[root(right)] = root(left);
        links.push({ left, similarity });
      }
    const components = new Map<number, typeof bodies>();
    bodies.forEach((body, position) => {
      const key = root(position);
      components.set(key, [...(components.get(key) ?? []), body]);
    });
    const lowest = new Map<number, number>();
    for (const link of links) {
      const key = root(link.left);
      lowest.set(key, Math.min(lowest.get(key) ?? 1, link.similarity));
    }
    for (const [key, members] of components) {
      if (new Set(members.map((member) => member.unit)).size < 2) continue;
      groups.push({
        name,
        definitions: members
          .map((member) => ({
            unit: member.unit,
            file: member.file,
            line: member.line,
            tokens: member.tokens.length,
          }))
          .sort((a, b) => a.file.localeCompare(b.file)),
        similarity: lowest.get(key) ?? 1,
        belowCloneGate: members.every((member) => member.tokens.length < CLONE_GATE_TOKENS),
      });
    }
  }
  return groups.sort(
    (a, b) => b.definitions.length - a.definitions.length || a.name.localeCompare(b.name),
  );
};
