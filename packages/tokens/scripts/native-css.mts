/**
 * Writes src/native.css, the phone app's theme, from tokens.css: React Native has no cascade,
 * `calc` on colours or rem, so every value is worked out here for light and for dark. Run
 * `pnpm --filter @novogent/tokens native` after tokens.css changes; the package's test refuses a
 * file that is out of date.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { oklchHex } from "../src/index.ts";

const source = fileURLToPath(new URL("../src/tokens.css", import.meta.url));
const target = fileURLToPath(new URL("../src/native.css", import.meta.url));

type Declarations = Map<string, string>;
interface Color {
  l: number;
  a: number;
  b: number;
  alpha: number;
}

const REM_PX = 16;

/** The rules at the top level of the stylesheet: what stands before each brace, and its body. */
function rulesOf(css: string): { head: string; body: string }[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: { head: string; body: string }[] = [];
  let depth = 0;
  let start = 0;
  let head = "";
  for (let at = 0; at < text.length; at += 1) {
    if (text[at] === "{") {
      if (depth === 0) {
        head = text.slice(start, at).trim();
        start = at + 1;
      }
      depth += 1;
    } else if (text[at] === "}") {
      depth -= 1;
      if (depth === 0) {
        rules.push({ head, body: text.slice(start, at) });
        start = at + 1;
      }
    }
  }
  return rules;
}

function declarationsOf(css: string, wanted: (head: string) => boolean): Declarations {
  const found: Declarations = new Map();
  for (const { head, body } of rulesOf(css))
    if (wanted(head))
      for (const [, name = "", value = ""] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))
        found.set(name, value.replace(/\s+/g, " ").trim());
  return found;
}

/** Splits a function's arguments at the commas that are its own. */
function argumentsOf(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let at = 0; at < text.length; at += 1) {
    if (text[at] === "(") depth += 1;
    else if (text[at] === ")") depth -= 1;
    else if (text[at] === "," && depth === 0) {
      parts.push(text.slice(start, at).trim());
      start = at + 1;
    }
  }
  return [...parts, text.slice(start).trim()];
}

/** Replaces each call of `name`, the innermost first, with what `to` makes of its arguments. */
function replaceCalls(text: string, name: string, to: (args: string) => string): string {
  let result = text;
  for (;;) {
    const at = result.lastIndexOf(`${name}(`);
    if (at < 0) return result;
    const open = at + name.length;
    let depth = 0;
    let end = open;
    do {
      if (result[end] === "(") depth += 1;
      if (result[end] === ")") depth -= 1;
      end += 1;
    } while (depth > 0);
    result = result.slice(0, at) + to(result.slice(open + 1, end - 1)) + result.slice(end);
  }
}

/** Works out `+ - * /` and brackets; at most one unit takes part, and the result keeps it. */
function calculate(expression: string): string {
  const tokens = expression.match(/\d*\.?\d+(?:%|[a-z]+)?|[()+\-*/]/g) ?? [];
  let unit = "";
  let at = 0;
  const factor = (): number => {
    const token = tokens[at++] ?? "";
    if (token === "-") return -factor();
    if (token === "(") {
      const value = sum();
      at += 1;
      return value;
    }
    unit = /(?:%|[a-z]+)$/.exec(token)?.[0] ?? unit;
    return Number.parseFloat(token);
  };
  const product = (): number => {
    let value = factor();
    while (tokens[at] === "*" || tokens[at] === "/")
      value = tokens[at++] === "*" ? value * factor() : value / factor();
    return value;
  };
  const sum = (): number => {
    let value = product();
    while (tokens[at] === "+" || tokens[at] === "-")
      value = tokens[at++] === "+" ? value + product() : value - product();
    return value;
  };
  return `${Number(sum().toFixed(5))}${unit}`;
}

function parseColor(text: string): Color {
  if (text === "transparent") return { l: 0, a: 0, b: 0, alpha: 0 };
  const [l = Number.NaN, c = Number.NaN, h = Number.NaN, alpha = 1] =
    /^oklch\(([^)]*)\)$/
      .exec(text)?.[1]
      ?.split(/[\s/]+/)
      .map(Number) ?? [];
  if ([l, c, h, alpha].some(Number.isNaN)) throw new Error(`tokens.css: not a colour: ${text}`);
  const turn = (h * Math.PI) / 180;
  return { l, a: c * Math.cos(turn), b: c * Math.sin(turn), alpha };
}

const writeColor = ({ l, a, b, alpha }: Color) =>
  `oklch(${l} ${Math.hypot(a, b)} ${((Math.atan2(b, a) * 180) / Math.PI + 360) % 360} / ${alpha})`;

/** `color-mix(in oklab, …)` of two colours, premultiplied by their alpha as CSS does. */
function mix(args: string): string {
  const [space, ...sides] = argumentsOf(args);
  if (space !== "in oklab" || sides.length !== 2) throw new Error(`tokens.css: color-mix(${args})`);
  const [first, second] = sides.map((side) => {
    const share = / ([\d.]+)%$/.exec(side);
    return {
      color: parseColor(share ? side.slice(0, share.index) : side),
      share: share ? Number(share[1]) / 100 : undefined,
    };
  });
  if (!first || !second) throw new Error(`tokens.css: color-mix(${args})`);
  const weight = first.share ?? 1 - (second.share ?? 0.5);
  const alpha = first.color.alpha * weight + second.color.alpha * (1 - weight);
  const part = (of: "l" | "a" | "b") =>
    alpha === 0
      ? 0
      : (first.color[of] * first.color.alpha * weight +
          second.color[of] * second.color.alpha * (1 - weight)) /
        alpha;
  return writeColor({ l: part("l"), a: part("a"), b: part("b"), alpha });
}

function hex(args: string): string {
  const { l, a, b, alpha } = parseColor(`oklch(${args})`);
  const solid = oklchHex(l, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360);
  return alpha === 1
    ? solid
    : solid +
        Math.round(alpha * 255)
          .toString(16)
          .padStart(2, "0");
}

/** A declaration's value with nothing left to work out on the phone. */
function resolve(value: string, all: Declarations): string {
  const plain = replaceCalls(value, "var", (args) => {
    const [name = "", fallback] = argumentsOf(args);
    const found = all.get(name) ?? fallback;
    if (found === undefined) throw new Error(`tokens.css: ${name} has no value`);
    return found;
  });
  const numbers = replaceCalls(plain, "calc", calculate);
  return replaceCalls(replaceCalls(numbers, "color-mix", mix), "oklch", hex).replace(
    /(\d*\.?\d+)rem\b/g,
    (_, rem: string) => `${Number(rem) * REM_PX}px`,
  );
}

/** Theme names the phone takes as they are; the rest of `@theme` is the browser's. */
const FIXED = /^--(?:text|radius|spacing|tracking|ease)-/;
const THEMED = /^--(?:color|shadow)-/;
/** The palette of charts and of a Bot's page, which the browser reads by its own name. */
const DATA = /^--ng-(data-\d)$/;

export function nativeCss(): string {
  const css = readFileSync(source, "utf8");
  const selects = (selector: string) => (head: string) =>
    !head.startsWith("@") &&
    head
      .split(",")
      .map((each) => each.trim())
      .includes(selector);
  const light = declarationsOf(css, selects(":root"));
  const dark = new Map([
    ...light,
    ...declarationsOf(css, selects(":root.dark")),
    // Declared from the ink again, as the browser does wherever the ink changes.
    ...declarationsOf(css, (head) => selects(".scheme-dark")(head) && selects(":root")(head)),
  ]);
  const theme = declarationsOf(css, (head) => head === "@theme inline");
  const sizes = new Map(
    [...theme].flatMap(([name, value]) =>
      /^--text-[a-z]+$/.test(name) ? [[name, Number.parseFloat(resolve(value, light))]] : [],
    ),
  );
  const fixed = [...theme].flatMap(([name, value]) => {
    if (!FIXED.test(name)) return [];
    const done = resolve(value, light);
    // Android and iOS take tracking in points, so an em is worked out against its own size.
    const size = sizes.get(name.replace(/--letter-spacing$/, ""));
    return [
      `  ${name}: ${
        name.endsWith("--letter-spacing") && size
          ? `${Number((Number.parseFloat(done) * size).toFixed(3))}px`
          : done
      };`,
    ];
  });
  const data = [...light].flatMap(([name]): [string, string][] => {
    const own = DATA.exec(name)?.[1];
    return own ? [[`--color-${own}`, `var(${name})`]] : [];
  });
  const themed = (all: Declarations, indent: string) =>
    [...theme, ...data].flatMap(([name, value]) =>
      THEMED.test(name) ? [`${indent}${name}: ${resolve(value, all)};`] : [],
    );
  return `/* Written by scripts/native-css.mts from tokens.css. Do not edit. */

@theme {
${[...fixed, ...themed(light, "  ")].join("\n")}
}

@layer theme {
  :root {
    @variant light {
${themed(light, "      ").join("\n")}
    }
    @variant dark {
${themed(dark, "      ").join("\n")}
    }
  }
}
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(target, nativeCss());
  console.log(`native theme: ${target}`);
}
