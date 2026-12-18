import { createExportResolver } from "../index/build";
import type { CallKind, CallRecord, ContextIndex, FileRecord, SymbolRef } from "../index/types";
import { findSymbols, sameRef } from "./queries";

/** One resolved use: `callee` is set for workspace code, `external` for a package specifier. */
export interface CallEdge {
  caller: SymbolRef;
  callee?: SymbolRef;
  external?: string;
  /** Member invoked on the callee, `fromEnv` in `HermesHub.fromEnv()`. */
  property?: string;
  /** The name as written at the use site, `ns.member` for namespace access. */
  written: string;
  kind: CallKind;
  line: number;
}

/** A declaration, or one invoked member of it when `property` is set. */
export interface CallTarget extends SymbolRef {
  property?: string;
}

export const targetLabel = (target: CallTarget): string =>
  target.property ? `${target.name}.${target.property}` : target.name;

const graphs = new WeakMap<ContextIndex, CallEdge[]>();

const resolveCall = (
  record: FileRecord,
  call: CallRecord,
  resolveExport: ReturnType<typeof createExportResolver>,
): Pick<CallEdge, "callee" | "external"> => {
  if (call.dynamic) {
    const entry = record.imports.find(
      (candidate) => candidate.dynamic && candidate.specifier === call.to,
    );
    if (!entry?.resolved) return { external: call.to };
    const callee = call.member ? resolveExport(entry.resolved, call.member) : undefined;
    return { callee: callee ?? { file: entry.resolved, name: "*" } };
  }
  for (const entry of record.imports) {
    if (entry.typeOnly) continue;
    let imported: string | undefined;
    if (entry.namespace === call.to) imported = call.member ?? "*";
    else if (entry.default === call.to) imported = "default";
    else imported = entry.names.find((name) => name.local === call.to)?.imported;
    if (imported === undefined) continue;
    if (!entry.resolved) return { external: entry.specifier };
    if (imported === "*") return { callee: { file: entry.resolved, name: "*" } };
    const callee = resolveExport(entry.resolved, imported);
    return callee ? { callee } : { external: entry.specifier };
  }
  return { callee: { file: record.path, name: call.to } };
};

/** Every resolved use in the index, built once per index object. */
export const callGraph = (index: ContextIndex): CallEdge[] => {
  const cached = graphs.get(index);
  if (cached) return cached;
  const resolveExport = createExportResolver(index.files);
  const edges: CallEdge[] = [];
  for (const record of Object.values(index.files)) {
    for (const call of record.calls) {
      edges.push({
        caller: { file: record.path, name: call.from },
        ...resolveCall(record, call, resolveExport),
        ...(call.property ? { property: call.property } : {}),
        written: call.dynamic
          ? `import("${call.to}")${call.member ? `.${call.member}` : ""}`
          : call.member || call.property
            ? `${call.to}.${call.member ?? call.property}`
            : call.to,
        kind: call.kind,
        line: call.line,
      });
    }
  }
  graphs.set(index, edges);
  return edges;
};

const sameTarget = (a: CallTarget, b: CallTarget): boolean =>
  sameRef(a, b) && a.property === b.property;

/** `Name.member` as the declaration name and the invoked member. */
const splitMember = (name: string): { name: string; property?: string } => {
  const dot = name.indexOf(".");
  return dot > 0 ? { name: name.slice(0, dot), property: name.slice(dot + 1) } : { name };
};

/**
 * Definitions a target names: `path#name` addresses one declaration, including
 * an unexported one; a bare name matches exported declarations and any
 * top-level declaration that appears in the graph under that name.
 * `Name.member` narrows to one invoked member, and a bare name that is only
 * ever invoked as a member (`fromEnv`) matches every holder it is invoked on.
 */
export const findCallTargets = (index: ContextIndex, target: string): CallTarget[] => {
  const hash = target.lastIndexOf("#");
  if (hash > 0) {
    const file = target.slice(0, hash);
    const named = splitMember(target.slice(hash + 1));
    return index.files[file] ? [{ file, ...named }] : [];
  }
  const { name, property } = splitMember(target);
  const refs: CallTarget[] = findSymbols(index, name).map((definition) => ({
    file: definition.file,
    name: definition.name,
    ...(property ? { property } : {}),
  }));
  const add = (ref: CallTarget | undefined): void => {
    if (ref && !refs.some((known) => sameTarget(known, ref))) refs.push(ref);
  };
  for (const edge of callGraph(index)) {
    for (const ref of [edge.callee, edge.caller])
      if (ref?.name === name) add({ ...ref, ...(property ? { property } : {}) });
    if (!property && edge.callee && edge.property === name) add({ ...edge.callee, property: name });
  }
  return refs.sort(
    (a, b) => a.file.localeCompare(b.file) || targetLabel(a).localeCompare(targetLabel(b)),
  );
};

/**
 * Direct uses, plus whole-module uses (`import()`, a bare namespace) of the
 * declaring file. A target with `property` keeps only invocations of that member.
 */
export const findCallers = (index: ContextIndex, definition: CallTarget): CallEdge[] =>
  callGraph(index)
    .filter((edge) =>
      definition.property
        ? sameRef(edge.callee, definition) && edge.property === definition.property
        : sameRef(edge.callee, definition) ||
          (edge.callee?.name === "*" &&
            edge.callee.file === definition.file &&
            edge.caller.file !== definition.file),
    )
    .sort((a, b) => a.caller.file.localeCompare(b.caller.file) || a.line - b.line);

export const findCallees = (index: ContextIndex, definition: SymbolRef): CallEdge[] =>
  callGraph(index)
    .filter((edge) => sameRef(edge.caller, definition))
    .sort((a, b) => a.line - b.line);
