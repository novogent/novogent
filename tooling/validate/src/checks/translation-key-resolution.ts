import type * as TS from "typescript";

import ts from "../compiler";
import {
  REFERENCE_LOCALE,
  hasKeyWithPrefix,
  localeDir,
  readLocale,
  resolveKey,
  sourceFor,
} from "../i18n-catalog";
import { literalText, violationAt, walkAst } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { isTestPath } from "../utils";

const REFERENCE_CATALOG = localeDir(REFERENCE_LOCALE);

/**
 * Check: Translation key resolution
 *
 * AGENTS.md "No literal UI text": a key with no English entry renders as its own path, because
 * i18next never throws; types, lint and tests pass while the screen reads `bots.titel`. This check
 * resolves every key it can know statically against the English catalog in `packages/i18n/src/locales/en/`:
 *
 *   - `t("group.key")` where `t` (or a renamed `tChat`) is bound by `useTranslation()` from
 *     `@novogent/i18n` or `react-i18next` in an enclosing scope (its `keyPrefix` applies), or is a
 *     parameter typed from `useTranslation` or `TFunction`;
 *   - `i18n.t("group.key")` and `i18next.t("group.key")`;
 *   - every `i18nKey="group.key"` attribute (`<Trans>`);
 *   - the fixed head of a template key, `t(\`botState.${state}\`)`, which must start some key.
 *
 * A key that names a group rather than a string renders an error text unless `returnObjects` is
 * set. A call with a `defaultValue` or `context`, a computed key or a `t` the check cannot trace
 * stays unchecked. Novogent has one namespace, `translation`.
 */

const CHECK_ID = "translation-key-resolution";
const I18N_MODULES = new Set(["@novogent/i18n", "react-i18next"]);
const NAMESPACE = "translation";

interface TranslatorScope {
  keyPrefix: string;
}

const DEFAULT_SCOPE: TranslatorScope = { keyPrefix: "" };

const isClientCode = (relativePath: string): boolean =>
  /\.(ts|tsx)$/.test(relativePath) &&
  (relativePath.startsWith("apps/web/src/") ||
    relativePath.startsWith("apps/native/") ||
    relativePath.startsWith("packages/ui/src/") ||
    relativePath.startsWith("packages/ui-native/src/") ||
    relativePath.startsWith("packages/core/src/")) &&
  !relativePath.includes("node_modules/") &&
  !isTestPath(relativePath);

/** Local names bound to `useTranslation` imported from an i18n module. */
const hookNames = (sourceFile: TS.SourceFile): Set<string> => {
  const names = new Set<string>();
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const specifier = literalText(statement.moduleSpecifier);
    if (!specifier || !I18N_MODULES.has(specifier)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      if ((element.propertyName ?? element.name).text === "useTranslation") {
        names.add(element.name.text);
      }
    }
  }
  return names;
};

const propertyValue = (
  object: TS.ObjectLiteralExpression,
  name: string,
): TS.Expression | undefined => {
  for (const property of object.properties) {
    if (
      ts.isPropertyAssignment(property) &&
      (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
      property.name.text === name
    ) {
      return property.initializer;
    }
  }
  return undefined;
};

const hasProperty = (object: TS.ObjectLiteralExpression, name: string): boolean =>
  object.properties.some(
    (property) =>
      property.name !== undefined &&
      (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
      property.name.text === name,
  );

/** The scope a `useTranslation(ns?, { keyPrefix }?)` call binds, or null when not literal. */
const hookScope = (call: TS.CallExpression): TranslatorScope | null => {
  const [namespaceArgument, optionsArgument] = call.arguments;
  const omitted =
    !namespaceArgument ||
    (ts.isIdentifier(namespaceArgument) && namespaceArgument.text === "undefined");
  if (!omitted) {
    const namespace = ts.isArrayLiteralExpression(namespaceArgument)
      ? literalText(namespaceArgument.elements[0])
      : literalText(namespaceArgument);
    if (namespace !== NAMESPACE) return null;
  }
  if (!optionsArgument) return DEFAULT_SCOPE;
  if (!ts.isObjectLiteralExpression(optionsArgument)) return null;
  const keyPrefixNode = propertyValue(optionsArgument, "keyPrefix");
  if (!keyPrefixNode) return DEFAULT_SCOPE;
  const keyPrefix = literalText(keyPrefixNode);
  return keyPrefix === undefined ? null : { keyPrefix };
};

const bindsName = (name: TS.BindingName, local: string): boolean => {
  if (ts.isIdentifier(name)) return name.text === local;
  return name.elements.some(
    (element) => !ts.isOmittedExpression(element) && bindsName(element.name, local),
  );
};

const TRANSLATOR_TYPE = /\buseTranslation\b|\bTFunction\b/;
/** `t`, or a renamed binding such as `const { t: tChat } = useTranslation(...)`. */
const TRANSLATOR_NAME = /^t(?:[A-Z]\w*)?$/;

/** The translator `local` names at `node`: the nearest enclosing declaration of that name. */
const translatorAt = (
  node: TS.Node,
  local: string,
  hooks: Set<string>,
  sourceFile: TS.SourceFile,
): TranslatorScope | null => {
  for (let scope = node.parent; scope; scope = scope.parent) {
    if (ts.isFunctionLike(scope)) {
      const parameter = scope.parameters.find((param) => bindsName(param.name, local));
      if (parameter) {
        return ts.isIdentifier(parameter.name) &&
          parameter.type &&
          TRANSLATOR_TYPE.test(parameter.type.getText(sourceFile))
          ? DEFAULT_SCOPE
          : null;
      }
    }
    if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) continue;
    for (const statement of scope.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (!bindsName(declaration.name, local)) continue;
        const init = declaration.initializer;
        if (
          !init ||
          !ts.isCallExpression(init) ||
          !ts.isIdentifier(init.expression) ||
          !hooks.has(init.expression.text) ||
          !ts.isObjectBindingPattern(declaration.name)
        ) {
          return null;
        }
        const element = declaration.name.elements.find(
          (candidate) => ts.isIdentifier(candidate.name) && candidate.name.text === local,
        );
        const bound = element && (element.propertyName ?? element.name);
        if (!bound || !ts.isIdentifier(bound) || bound.text !== "t") return null;
        return hookScope(init);
      }
    }
  }
  return null;
};

type KeyRequest =
  | { kind: "exact"; key: string; node: TS.Node; returnObjects: boolean }
  | { kind: "prefix"; prefix: string; node: TS.Node };

/** The key a `t(...)` call asks for, or null when the call is not statically resolvable. */
const requestOf = (call: TS.CallExpression, scope: TranslatorScope): KeyRequest | null => {
  const [keyArgument, options] = call.arguments;
  if (!keyArgument) return null;
  let returnObjects = false;
  if (options) {
    // A string second argument is i18next's default value: the key never renders raw.
    if (!ts.isObjectLiteralExpression(options)) return null;
    if (hasProperty(options, "defaultValue") || hasProperty(options, "context")) return null;
    const namespace = propertyValue(options, "ns");
    if (namespace && literalText(namespace) !== NAMESPACE) return null;
    returnObjects = propertyValue(options, "returnObjects")?.kind === ts.SyntaxKind.TrueKeyword;
  }
  const prefix = scope.keyPrefix ? `${scope.keyPrefix}.` : "";
  const literal = literalText(keyArgument);
  if (literal !== undefined) {
    const key = literal.startsWith(`${NAMESPACE}:`) ? literal.slice(NAMESPACE.length + 1) : literal;
    return { kind: "exact", key: `${prefix}${key}`, node: keyArgument, returnObjects };
  }
  if (ts.isTemplateExpression(keyArgument) && keyArgument.head.text.length > 0) {
    return { kind: "prefix", prefix: `${prefix}${keyArgument.head.text}`, node: keyArgument };
  }
  return null;
};

const SUGGESTION = `Add the key to its group file in ${REFERENCE_CATALOG}/ and ${localeDir("tr")}/, or fix the key.`;

export const translationKeyResolution: CheckDefinition = {
  id: CHECK_ID,
  name: "Translation key resolution",
  severity: "error",
  fileFilter: isClientCode,

  check: (ctx): Violation[] => {
    if (!/\bt(?:[A-Z]\w*)?\(|i18nKey/.test(ctx.content)) return [];
    const catalog = readLocale(
      ctx.repoRoot,
      REFERENCE_LOCALE,
      undefined,
      sourceFor(ctx.repoRoot, ctx.mode),
    );
    if (!catalog || !catalog.complete) return [];
    const hooks = hookNames(ctx.sourceFile);
    const requests: KeyRequest[] = [];

    walkAst(ctx.sourceFile, (node) => {
      if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && node.name.text === "i18nKey") {
        const initializer = node.initializer;
        const literal =
          initializer && ts.isStringLiteral(initializer)
            ? initializer
            : initializer && ts.isJsxExpression(initializer) && initializer.expression
              ? initializer.expression
              : undefined;
        const key = literalText(literal);
        if (literal && key !== undefined) {
          requests.push({ kind: "exact", key, node: literal, returnObjects: false });
        }
        return;
      }
      if (!ts.isCallExpression(node)) return;
      const callee = node.expression;
      let scope: TranslatorScope | null = null;
      if (ts.isIdentifier(callee) && TRANSLATOR_NAME.test(callee.text)) {
        scope = translatorAt(node, callee.text, hooks, ctx.sourceFile);
      } else if (
        ts.isPropertyAccessExpression(callee) &&
        callee.name.text === "t" &&
        ts.isIdentifier(callee.expression) &&
        (callee.expression.text === "i18n" || callee.expression.text === "i18next")
      ) {
        scope = DEFAULT_SCOPE;
      }
      if (!scope) return;
      const request = requestOf(node, scope);
      if (request) requests.push(request);
    });

    const violations: Violation[] = [];
    for (const request of requests) {
      if (request.kind === "prefix") {
        if (!hasKeyWithPrefix(catalog, request.prefix)) {
          violations.push(
            violationAt(
              ctx,
              CHECK_ID,
              request.node,
              `No key in ${REFERENCE_CATALOG} starts with "${request.prefix}".`,
              SUGGESTION,
            ),
          );
        }
        continue;
      }
      const resolution = resolveKey(catalog, request.key);
      if (resolution === "missing") {
        violations.push(
          violationAt(
            ctx,
            CHECK_ID,
            request.node,
            `Translation key "${request.key}" is not in ${REFERENCE_CATALOG}.`,
            SUGGESTION,
          ),
        );
      } else if (resolution === "group" && !request.returnObjects) {
        violations.push(
          violationAt(
            ctx,
            CHECK_ID,
            request.node,
            `Translation key "${request.key}" names a group of strings, not a string.`,
            SUGGESTION,
          ),
        );
      }
    }
    return violations;
  },
};
