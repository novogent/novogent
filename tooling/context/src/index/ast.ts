import ts from "typescript";

import type {
  CallRecord,
  ExportRecord,
  FileRecord,
  ImportRecord,
  ProcedureRecord,
  RouterRefRecord,
  TableWriteRecord,
} from "./types";

export type FileExtraction = Omit<FileRecord, "hash" | "unit">;

const scriptKind = (path: string): ts.ScriptKind => {
  if (path.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (path.endsWith(".jsx")) return ts.ScriptKind.JSX;
  if (/\.[cm]?js$/.test(path)) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
};

export const parseSource = (path: string, content: string): ts.SourceFile =>
  ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true, scriptKind(path));

const lineOf = (source: ts.SourceFile, node: ts.Node): number =>
  source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

const endLineOf = (source: ts.SourceFile, node: ts.Node): number =>
  source.getLineAndCharacterOfPosition(node.getEnd()).line + 1;

const modifiersOf = (node: ts.Node): readonly ts.ModifierLike[] =>
  ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []) : [];

const hasExport = (node: ts.Node): boolean =>
  modifiersOf(node).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

const hasDefault = (node: ts.Node): boolean =>
  modifiersOf(node).some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);

const jsDocSummary = (node: ts.Node): string | undefined => {
  const docs = (node as { jsDoc?: ts.JSDoc[] }).jsDoc;
  const last = docs?.[docs.length - 1];
  if (!last?.comment) return undefined;
  const text =
    typeof last.comment === "string"
      ? last.comment
      : last.comment.map((part) => part.text).join("");
  const firstParagraph = text.split(/\n\s*\n/)[0] ?? "";
  const collapsed = firstParagraph.replace(/\s+/g, " ").trim();
  const sentence = collapsed.match(/^(.+?[.!?])(\s|$)/)?.[1] ?? collapsed;
  return sentence.length > 200 ? `${sentence.slice(0, 197)}…` : sentence || undefined;
};

const unwrap = (node: ts.Expression): ts.Expression => {
  let current = node;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isTypeAssertionExpression(current) ||
    ts.isNonNullExpression(current)
  ) {
    current = current.expression;
  }
  return current;
};

const propertyKey = (name: ts.PropertyName): string | undefined => {
  if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) return name.text;
  if (ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text;
  if (ts.isNoSubstitutionTemplateLiteral(name)) return name.text;
  return undefined;
};

const calleeName = (call: ts.CallExpression): string => {
  const callee = unwrap(call.expression);
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
  return "";
};

const enclosingDeclarationName = (node: ts.Node): string | undefined => {
  let current: ts.Node | undefined = node;
  while (current) {
    if (ts.isVariableDeclaration(current) && ts.isIdentifier(current.name)) {
      return current.name.text;
    }
    if (ts.isSourceFile(current)) return undefined;
    current = current.parent;
  }
  return undefined;
};

const WRITE_OPS = new Set(["insert", "update", "delete"]);

/** Source text of a schema argument, whitespace collapsed and capped so a long inline object stays one line. */
const schemaText = (node: ts.Expression, source: ts.SourceFile): string => {
  const text = node.getText(source).replace(/\s+/g, " ").trim();
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
};

/** Calls that finish an oRPC procedure builder. */
const PROCEDURE_END = new Set(["handler", "callable", "actionable"]);

type ProcedureShape = Omit<ProcedureRecord, "router" | "key" | "file" | "line" | "endLine" | "doc">;

/**
 * `base.use(mw).input(x).output(y).handler(fn)` read from the outermost call
 * inward. Anything else, including a chain whose root is not an identifier,
 * is not a procedure.
 */
const procedureOf = (
  expression: ts.Expression,
  source: ts.SourceFile,
): ProcedureShape | undefined => {
  const outer = unwrap(expression);
  if (!ts.isCallExpression(outer) || !PROCEDURE_END.has(calleeName(outer))) return undefined;
  if (!ts.isPropertyAccessExpression(unwrap(outer.expression))) return undefined;
  const shape: ProcedureShape = { base: "", middleware: [], stream: false };
  let node: ts.Expression = outer;
  for (let depth = 0; depth < 40; depth++) {
    node = unwrap(node);
    if (ts.isCallExpression(node)) {
      const callee = unwrap(node.expression);
      if (ts.isPropertyAccessExpression(callee)) {
        const [first] = node.arguments;
        const step = callee.name.text;
        // The outermost `.input`/`.output` wins, as in the builder.
        if (step === "input" && first && shape.input === undefined)
          shape.input = schemaText(first, source);
        if (step === "output" && first && shape.output === undefined) {
          shape.output = schemaText(first, source);
          shape.stream = /^eventIterator\s*\(/.test(shape.output);
        }
        if (step === "use")
          for (const argument of node.arguments) {
            const value = unwrap(argument);
            shape.middleware.unshift(
              ts.isIdentifier(value) ? value.text : schemaText(value, source).slice(0, 40),
            );
          }
        node = callee.expression;
        continue;
      }
      if (ts.isIdentifier(callee)) {
        shape.base = `${callee.text}()`;
        return shape;
      }
      return undefined;
    }
    if (ts.isPropertyAccessExpression(node)) {
      node = node.expression;
      continue;
    }
    if (ts.isIdentifier(node)) {
      shape.base = node.text;
      return shape;
    }
    return undefined;
  }
  return undefined;
};

/** A factory with one direct return gives every mounted key the same builder contract. */
function localFactories(source: ts.SourceFile) {
  const found = new Map<string, ProcedureShape>();
  function read(name: string, body: ts.ConciseBody) {
    const value = ts.isBlock(body)
      ? body.statements.length === 1 &&
        body.statements[0] &&
        ts.isReturnStatement(body.statements[0])
        ? body.statements[0].expression
        : undefined
      : body;
    const shape = value && procedureOf(value, source);
    if (shape) found.set(name, shape);
  }
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name && statement.body)
      read(statement.name.text, statement.body);
    if (!ts.isVariableStatement(statement)) continue;
    for (const entry of statement.declarationList.declarations) {
      if (!ts.isIdentifier(entry.name) || !entry.initializer) continue;
      const fn = unwrap(entry.initializer);
      if (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) read(entry.name.text, fn.body);
    }
  }
  return found;
}

/** `o.router({…})` / `os.router({…})`: the object it composes. */
const routerCallObject = (expression: ts.Expression): ts.ObjectLiteralExpression | undefined => {
  if (!ts.isCallExpression(expression) || calleeName(expression) !== "router") return undefined;
  const [first] = expression.arguments;
  const value = first ? unwrap(first) : undefined;
  return value && ts.isObjectLiteralExpression(value) ? value : undefined;
};

/**
 * Procedures and nested router references of one top-level router object.
 * Inline objects nest under dotted keys; an identifier value or a shorthand
 * names another router (or a procedure constant) that the build resolves.
 */
const readRouter = (
  router: string,
  object: ts.ObjectLiteralExpression,
  factories: ReadonlyMap<string, ProcedureShape>,
  source: ts.SourceFile,
  path: string,
): { procedures: ProcedureRecord[]; refs: RouterRefRecord[] } => {
  const procedures: ProcedureRecord[] = [];
  const refs: RouterRefRecord[] = [];
  const walk = (literal: ts.ObjectLiteralExpression, prefix: string, depth: number): void => {
    if (depth > 8) return;
    for (const property of literal.properties) {
      const line = lineOf(source, property);
      if (ts.isSpreadAssignment(property)) {
        const target = unwrap(property.expression);
        if (ts.isIdentifier(target)) refs.push({ router, key: prefix, target: target.text, line });
        continue;
      }
      if (ts.isShorthandPropertyAssignment(property)) {
        const key = property.name.text;
        refs.push({ router, key: prefix ? `${prefix}.${key}` : key, target: key, line });
        continue;
      }
      if (!ts.isPropertyAssignment(property)) continue;
      const key = propertyKey(property.name);
      if (!key) continue;
      const full = prefix ? `${prefix}.${key}` : key;
      const value = unwrap(property.initializer);
      if (ts.isIdentifier(value)) {
        refs.push({ router, key: full, target: value.text, line });
        continue;
      }
      const nested = ts.isObjectLiteralExpression(value) ? value : routerCallObject(value);
      if (nested) {
        walk(nested, full, depth + 1);
        continue;
      }
      const shape =
        procedureOf(value, source) ??
        (ts.isCallExpression(value) && ts.isIdentifier(value.expression)
          ? factories.get(value.expression.text)
          : undefined);
      if (shape)
        procedures.push({
          router,
          key: full,
          ...shape,
          doc: jsDocSummary(property),
          file: path,
          line,
          endLine: endLineOf(source, property),
        });
    }
  };
  walk(object, "", 0);
  return { procedures, refs };
};

export const MODULE_SCOPE = "(module)";

/**
 * Exports a dynamic import reads by name: `const { a, b: c } = await import(…)`
 * and `(await import(…)).a`. Undefined when the module object escapes whole.
 */
const dynamicImportMembers = (call: ts.Node): string[] | undefined => {
  let current: ts.Node = call.parent;
  while (ts.isParenthesizedExpression(current) || ts.isAwaitExpression(current))
    current = current.parent;
  if (
    ts.isVariableDeclaration(current) &&
    ts.isObjectBindingPattern(current.name) &&
    current.name.elements.every((element) => !element.dotDotDotToken)
  )
    return current.name.elements.flatMap((element) => {
      const name = element.propertyName ?? element.name;
      return ts.isIdentifier(name) ? [name.text] : [];
    });
  if (ts.isPropertyAccessExpression(current)) return [current.name.text];
  return undefined;
};

/** The literal specifier of an `import("…")` call; a computed specifier is not resolvable. */
const dynamicImportSpecifier = (node: ts.Node): string | undefined => {
  if (!ts.isCallExpression(node) || node.expression.kind !== ts.SyntaxKind.ImportKeyword)
    return undefined;
  const first = node.arguments[0];
  return first && (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first))
    ? first.text
    : undefined;
};

const topLevelName = (statement: ts.Statement, node: ts.Node): string => {
  if (ts.isVariableStatement(statement)) {
    const declaration = statement.declarationList.declarations.find(
      (candidate) => node.pos >= candidate.pos && node.end <= candidate.end,
    );
    return declaration && ts.isIdentifier(declaration.name) ? declaration.name.text : MODULE_SCOPE;
  }
  if (
    ts.isFunctionDeclaration(statement) ||
    ts.isClassDeclaration(statement) ||
    ts.isEnumDeclaration(statement)
  ) {
    return statement.name?.text ?? "default";
  }
  if (ts.isExportAssignment(statement)) return "default";
  return MODULE_SCOPE;
};

/** Declaration names, member names and specifiers are not uses; a shorthand `{ foo }` is. */
const isNonUseName = (id: ts.Identifier): boolean => {
  const parent = id.parent;
  if (ts.isShorthandPropertyAssignment(parent)) return false;
  if ((parent as { name?: ts.Node }).name === id) return true;
  return (
    ((ts.isBindingElement(parent) ||
      ts.isImportSpecifier(parent) ||
      ts.isExportSpecifier(parent)) &&
      parent.propertyName === id) ||
    ts.isExportSpecifier(parent) ||
    ts.isJsxClosingElement(parent) ||
    ts.isQualifiedName(parent)
  );
};

/** Type annotations, `typeof` queries and implements clauses are not value uses; `class X extends Y` is. */
const inTypePosition = (id: ts.Identifier): boolean => {
  for (let current = id.parent; !ts.isSourceFile(current);) {
    if (ts.isExpressionWithTypeArguments(current)) {
      const clause = current.parent;
      return !(
        ts.isHeritageClause(clause) &&
        clause.token === ts.SyntaxKind.ExtendsKeyword &&
        ts.isClassLike(clause.parent)
      );
    }
    if (
      ts.isTypeNode(current) ||
      ts.isInterfaceDeclaration(current) ||
      ts.isTypeAliasDeclaration(current)
    )
      return true;
    current = current.parent;
  }
  return false;
};

const useKind = (node: ts.Expression): CallRecord["kind"] => {
  const parent = node.parent;
  if ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.expression === node)
    return "call";
  if (ts.isTaggedTemplateExpression(parent) && parent.tag === node) return "call";
  if (
    (ts.isJsxOpeningElement(parent) || ts.isJsxSelfClosingElement(parent)) &&
    parent.tagName === node
  )
    return "jsx";
  return "ref";
};

/**
 * Value uses of imported and top-level identifiers, attributed to the
 * top-level declaration containing them. Purely syntactic: a local that
 * shadows an import is misattributed. A member invoked on a tracked name
 * (`HermesHub.fromEnv()`) is kept as `property`; method calls on local
 * values are not followed because resolving them needs the type checker.
 */
const extractCalls = (
  source: ts.SourceFile,
  imports: ImportRecord[],
  topLevel: Set<string>,
): CallRecord[] => {
  const tracked = new Set(topLevel);
  const namespaces = new Set<string>();
  for (const entry of imports) {
    if (entry.typeOnly) continue;
    if (entry.default) tracked.add(entry.default);
    if (entry.namespace) {
      tracked.add(entry.namespace);
      namespaces.add(entry.namespace);
    }
    for (const name of entry.names) if (!name.typeOnly) tracked.add(name.local);
  }
  const calls: CallRecord[] = [];
  const seen = new Set<string>();
  for (const statement of source.statements) {
    if (
      ts.isImportDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement) ||
      ts.isTypeAliasDeclaration(statement)
    )
      continue;
    const visit = (node: ts.Node): void => {
      const specifier = dynamicImportSpecifier(node);
      if (specifier) {
        const from = topLevelName(statement, node);
        for (const member of dynamicImportMembers(node) ?? [undefined]) {
          const key = `${from}\0${specifier}\0import\0${member ?? ""}`;
          if (seen.has(key)) continue;
          seen.add(key);
          calls.push({
            from,
            to: specifier,
            ...(member ? { member } : {}),
            dynamic: true,
            kind: "ref",
            line: lineOf(source, node),
          });
        }
      }
      if (
        ts.isIdentifier(node) &&
        tracked.has(node.text) &&
        !isNonUseName(node) &&
        !inTypePosition(node)
      ) {
        const from = topLevelName(statement, node);
        const parent = node.parent;
        const accessed =
          ts.isPropertyAccessExpression(parent) && parent.expression === node ? parent : undefined;
        const member = accessed && namespaces.has(node.text) ? accessed.name.text : undefined;
        // Only invoked members are kept apart: a plain read such as `user.id` stays a use of the holder.
        const property =
          accessed && !member && useKind(accessed) !== "ref" ? accessed.name.text : undefined;
        const kind = useKind(accessed && (member || property) ? accessed : node);
        const key = `${from}\0${node.text}\0${member ?? ""}\0${property ?? ""}\0${kind}`;
        if (!(from === node.text && topLevel.has(from)) && !seen.has(key)) {
          seen.add(key);
          calls.push({
            from,
            to: node.text,
            ...(member ? { member } : {}),
            ...(property ? { property } : {}),
            kind,
            line: lineOf(source, node),
          });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(statement);
  }
  return calls;
};

/** Top-level spans named as `topLevelName` names them; each variable of a multi-declaration statement gets its own span. */
const declarationSpans = (source: ts.SourceFile): FileRecord["declarations"] => {
  const spans: FileRecord["declarations"] = [];
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) continue;
    const nodes: ts.Node[] = ts.isVariableStatement(statement)
      ? [...statement.declarationList.declarations]
      : [statement];
    for (const node of nodes) {
      const name =
        ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)
          ? statement.name.text
          : topLevelName(statement, node);
      // The first declarator carries the `export const` keywords on its statement's lines.
      const start = node === nodes[0] ? statement : node;
      spans.push({
        name,
        line: lineOf(source, start),
        endLine: endLineOf(source, node),
      });
    }
  }
  return spans;
};

const declarationKind = (statement: ts.Statement): ExportRecord["kind"] =>
  ts.isFunctionDeclaration(statement)
    ? "function"
    : ts.isClassDeclaration(statement)
      ? "class"
      : ts.isInterfaceDeclaration(statement)
        ? "interface"
        : ts.isEnumDeclaration(statement)
          ? "enum"
          : "type";

/** Extract every fact the index needs from one source file. */
export const extractFile = (path: string, content: string): FileExtraction => {
  const source = parseSource(path, content);
  const record: FileExtraction = {
    path,
    imports: [],
    exports: [],
    calls: [],
    aliases: [],
    writes: [],
    procedures: [],
    routerRefs: [],
    declarations: declarationSpans(source),
    tableDeclarations: [],
  };
  const topLevel = new Set<string>();
  const factories = localFactories(source);

  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const clause = statement.importClause;
      const entry: ImportRecord = {
        specifier: statement.moduleSpecifier.text,
        names: [],
        typeOnly: clause?.isTypeOnly ?? false,
      };
      if (clause?.name) entry.default = clause.name.text;
      if (clause?.namedBindings) {
        if (ts.isNamespaceImport(clause.namedBindings)) {
          entry.namespace = clause.namedBindings.name.text;
        } else {
          for (const element of clause.namedBindings.elements) {
            entry.names.push({
              imported: element.propertyName?.text ?? element.name.text,
              local: element.name.text,
              ...(element.isTypeOnly ? { typeOnly: true } : {}),
            });
          }
        }
      }
      record.imports.push(entry);
      continue;
    }
    if (ts.isExportDeclaration(statement)) {
      const from =
        statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)
          ? statement.moduleSpecifier.text
          : undefined;
      const line = lineOf(source, statement);
      const endLine = endLineOf(source, statement);
      if (!statement.exportClause) {
        record.exports.push({ name: "*", kind: "star", line, endLine, from });
      } else if (ts.isNamespaceExport(statement.exportClause)) {
        record.exports.push({
          name: statement.exportClause.name.text,
          kind: "reexport",
          line,
          endLine,
          from,
          source: "*",
        });
      } else {
        for (const element of statement.exportClause.elements) {
          record.exports.push({
            name: element.name.text,
            kind: "reexport",
            line,
            endLine,
            from,
            source: element.propertyName?.text ?? element.name.text,
          });
        }
      }
      continue;
    }
    if (ts.isExportAssignment(statement)) {
      const value = unwrap(statement.expression);
      const line = lineOf(source, statement);
      const endLine = endLineOf(source, statement);
      // `export default Name` is the declaration `Name`, so callers and impact meet one record.
      record.exports.push(
        ts.isIdentifier(value)
          ? { name: "default", kind: "reexport", line, endLine, source: value.text }
          : { name: "default", kind: "const", line, endLine, doc: jsDocSummary(statement) },
      );
      continue;
    }
    if (ts.isVariableStatement(statement)) {
      const exported = hasExport(statement);
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) continue;
        const name = declaration.name.text;
        topLevel.add(name);
        if (declaration.initializer) {
          const literal = unwrap(declaration.initializer);
          const target =
            ts.isCallExpression(literal) && ts.isIdentifier(unwrap(literal.expression))
              ? unwrap(literal.expression)
              : literal;
          if (ts.isIdentifier(target)) record.aliases.push({ name, target: target.text });
          const object = ts.isObjectLiteralExpression(literal)
            ? literal
            : routerCallObject(literal);
          if (object) {
            const { procedures, refs } = readRouter(name, object, factories, source, path);
            // Plain objects of identifiers (catalogs, resource maps) are not routers.
            if (
              procedures.length ||
              /router/i.test(name) ||
              refs.some((ref) => ref.target.endsWith("Router"))
            ) {
              record.procedures.push(...procedures);
              record.routerRefs.push(...refs);
            }
          } else {
            const shape = procedureOf(literal, source);
            if (shape)
              record.procedures.push({
                router: name,
                key: "",
                ...shape,
                doc: jsDocSummary(statement),
                file: path,
                line: lineOf(source, statement),
                endLine: endLineOf(source, statement),
              });
          }
        }
        if (exported) {
          record.exports.push({
            name,
            kind: "const",
            line: lineOf(source, statement),
            endLine: endLineOf(source, statement),
            doc: jsDocSummary(statement),
          });
        }
      }
      continue;
    }
    if (
      (ts.isFunctionDeclaration(statement) ||
        ts.isClassDeclaration(statement) ||
        ts.isEnumDeclaration(statement)) &&
      statement.name
    )
      topLevel.add(statement.name.text);
    const named =
      ts.isFunctionDeclaration(statement) ||
      ts.isClassDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement) ||
      ts.isTypeAliasDeclaration(statement) ||
      ts.isEnumDeclaration(statement)
        ? statement
        : undefined;
    if (named && hasExport(named)) {
      const line = lineOf(source, named);
      const endLine = endLineOf(source, named);
      if (named.name)
        record.exports.push({
          name: named.name.text,
          kind: declarationKind(named),
          line,
          endLine,
          doc: jsDocSummary(named),
        });
      if (hasDefault(named))
        record.exports.push(
          named.name
            ? { name: "default", kind: "reexport", line, endLine, source: named.name.text }
            : { name: "default", kind: declarationKind(named), line, endLine },
        );
    }
  }

  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const name = calleeName(node);
      const first = node.arguments[0];
      const target = first ? unwrap(first) : undefined;
      const namespaced =
        target && ts.isPropertyAccessExpression(target) && ts.isIdentifier(target.expression)
          ? { local: target.expression.text, member: target.name.text }
          : undefined;
      if (
        WRITE_OPS.has(name) &&
        target &&
        (ts.isIdentifier(target) || namespaced) &&
        ts.isPropertyAccessExpression(unwrap(node.expression))
      ) {
        record.writes.push({
          ...(namespaced ?? { local: (target as ts.Identifier).text }),
          op: name as TableWriteRecord["op"],
          line: lineOf(source, node),
        });
      }
      const declaration = enclosingDeclarationName(node);
      if (name === "sqliteTable" && first && ts.isStringLiteral(first) && declaration) {
        record.tableDeclarations.push({
          symbol: declaration,
          name: first.text,
          line: lineOf(source, node),
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(source, visit);
  record.calls = extractCalls(source, record.imports, topLevel);
  const dynamicSpecifiers = new Set(
    record.calls.filter((call) => call.dynamic).map((call) => call.to),
  );
  for (const specifier of dynamicSpecifiers)
    record.imports.push({ specifier, names: [], typeOnly: false, dynamic: true });

  record.writes.sort((a, b) => a.line - b.line);
  record.procedures.sort((a, b) => a.line - b.line);
  return record;
};
