import type { ContextIndex } from "../index/types";
import { isTestPath } from "./queries";

export const HIT_KINDS = ["symbol", "table", "route", "unit", "pattern", "decision"] as const;

export type HitKind = (typeof HIT_KINDS)[number];

/** One ranked match; `name` is what the kind's own query (`ctx symbol`, `ctx table`, …) accepts. */
export interface SearchHit {
  kind: HitKind;
  name: string;
  file?: string;
  line?: number;
  detail?: string;
  score: number;
}

interface Document {
  hit: Omit<SearchHit, "score">;
  terms: Map<string, number>;
  length: number;
  /** Lowercased name without separators, for the exact-name bonus. */
  compact: string;
}

interface SearchIndex {
  documents: Document[];
  frequency: Map<string, number>;
  averageLength: number;
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "by",
  "do",
  "does",
  "for",
  "from",
  "how",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "the",
  "to",
  "we",
  "what",
  "where",
  "which",
  "who",
  "with",
]);

/** Crude suffix folding so `sending`, `sends` and `send` meet; applied to corpus and query alike. */
const stem = (term: string): string => {
  let stemmed = term;
  if (stemmed.length > 4 && stemmed.endsWith("ies")) stemmed = `${stemmed.slice(0, -3)}y`;
  else if (stemmed.length > 5 && stemmed.endsWith("ing")) stemmed = stemmed.slice(0, -3);
  else if (stemmed.length > 4 && stemmed.endsWith("ed")) stemmed = stemmed.slice(0, -2);
  else if (stemmed.length > 3 && stemmed.endsWith("s") && !stemmed.endsWith("ss"))
    stemmed = stemmed.slice(0, -1);
  if (stemmed.length > 4 && stemmed.endsWith("e")) stemmed = stemmed.slice(0, -1);
  return stemmed;
};

/** Words of an identifier, path or sentence: camelCase, snake_case, kebab-case and dotted names split apart. */
export const tokenize = (text: string): string[] =>
  text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((term) => term.length > 1 && !STOP_WORDS.has(term))
    .map(stem);

const compact = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, "");

// A name term outweighs a doc summary term, which outweighs a directory name.
const NAME_WEIGHT = 3;
const DETAIL_WEIGHT = 1;
const PATH_WEIGHT = 0.5;

const documentOf = (hit: Omit<SearchHit, "score">, names: string[], detail?: string): Document => {
  const terms = new Map<string, number>();
  const add = (text: string | undefined, weight: number): void => {
    for (const term of tokenize(text ?? "")) terms.set(term, (terms.get(term) ?? 0) + weight);
  };
  for (const name of names) add(name, NAME_WEIGHT);
  add(detail, DETAIL_WEIGHT);
  add(hit.file, PATH_WEIGHT);
  let length = 0;
  for (const weight of terms.values()) length += weight;
  return { hit, terms, length, compact: compact(hit.name) };
};

const buildDocuments = (index: ContextIndex): Document[] => {
  const documents: Document[] = [];
  for (const record of Object.values(index.files)) {
    if (isTestPath(record.path)) continue;
    for (const entry of record.exports) {
      if (entry.kind === "reexport" || entry.kind === "star") continue;
      const hit = {
        kind: "symbol" as const,
        name: entry.name,
        file: record.path,
        line: entry.line,
        detail: entry.doc,
      };
      documents.push(documentOf(hit, [entry.name], entry.doc));
    }
    for (const procedure of record.procedures) {
      const name = procedure.path ?? [procedure.router, procedure.key].filter(Boolean).join(".");
      const detail = [procedure.doc, procedure.stream ? "streams" : undefined, procedure.base]
        .filter(Boolean)
        .join("  ");
      const hit = {
        kind: "route" as const,
        name,
        file: procedure.file,
        line: procedure.line,
        detail: detail || undefined,
      };
      documents.push(documentOf(hit, [name, procedure.router], procedure.doc));
    }
  }
  for (const table of index.tables) {
    const hit = {
      kind: "table" as const,
      name: table.name,
      file: table.file,
      line: table.line,
      detail: `table${table.unit ? ` of ${table.unit}` : ""}`,
    };
    documents.push(
      documentOf(hit, [table.name, table.symbol], table.columns.map((c) => c.name).join(" ")),
    );
  }
  for (const unit of Object.values(index.units))
    documents.push(
      documentOf({ kind: "unit", name: unit.name, file: unit.dir, detail: unit.kind }, [
        unit.name,
        unit.dir,
      ]),
    );
  for (const pattern of index.patterns)
    documents.push(
      documentOf(
        {
          kind: "pattern",
          name: pattern.id,
          file: pattern.exemplar.file,
          detail: pattern.title,
        },
        [pattern.id, pattern.title],
        pattern.notes,
      ),
    );
  for (const adr of index.adrs)
    documents.push(
      documentOf(
        { kind: "decision", name: adr.id, file: adr.file, detail: adr.title },
        [adr.title],
        adr.owner,
      ),
    );
  return documents;
};

const indexes = new WeakMap<ContextIndex, SearchIndex>();

const searchIndexOf = (index: ContextIndex): SearchIndex => {
  const cached = indexes.get(index);
  if (cached) return cached;
  const documents = buildDocuments(index);
  const frequency = new Map<string, number>();
  let total = 0;
  for (const document of documents) {
    total += document.length;
    for (const term of document.terms.keys()) frequency.set(term, (frequency.get(term) ?? 0) + 1);
  }
  const built = {
    documents,
    frequency,
    averageLength: documents.length ? total / documents.length : 1,
  };
  indexes.set(index, built);
  return built;
};

const K1 = 1.2;
const B = 0.75;

export interface SearchOptions {
  limit?: number;
  kinds?: readonly HitKind[];
}

/**
 * BM25 over names, doc summaries and paths of every indexed fact. A document
 * matching more of the query's words outranks one that repeats a single word,
 * and an exact name match ranks first. Lexical only: a synonym the source never
 * uses is not found.
 */
export const search = (
  index: ContextIndex,
  query: string,
  options: SearchOptions = {},
): { hits: SearchHit[]; total: number } => {
  const terms = [...new Set(tokenize(query))];
  if (!terms.length) return { hits: [], total: 0 };
  const { documents, frequency, averageLength } = searchIndexOf(index);
  const kinds = options.kinds?.length ? new Set(options.kinds) : undefined;
  const wanted = compact(query);
  const hits: SearchHit[] = [];
  for (const document of documents) {
    if (kinds && !kinds.has(document.hit.kind)) continue;
    let score = 0;
    let matched = 0;
    for (const term of terms) {
      const weight = document.terms.get(term);
      if (!weight) continue;
      matched += 1;
      const df = frequency.get(term) ?? 0;
      const idf = Math.log(1 + (documents.length - df + 0.5) / (df + 0.5));
      score +=
        (idf * weight * (K1 + 1)) / (weight + K1 * (1 - B + (B * document.length) / averageLength));
    }
    if (!matched) continue;
    score *= (matched / terms.length) ** 2;
    if (document.compact === wanted) score *= 4;
    hits.push({ ...document.hit, score });
  }
  hits.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return { hits: hits.slice(0, options.limit ?? 20), total: hits.length };
};

/** Distinct names close to a query that found nothing, for a "did you mean" line. */
export const suggestNames = (
  index: ContextIndex,
  query: string,
  kinds: readonly HitKind[],
  limit = 5,
): string[] => {
  const names: string[] = [];
  for (const hit of search(index, query, { kinds, limit: 50 }).hits) {
    if (!names.includes(hit.name)) names.push(hit.name);
    if (names.length === limit) break;
  }
  return names;
};
