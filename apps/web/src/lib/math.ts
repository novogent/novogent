import katex from "katex";

/**
 * TeX as MathML the browser draws itself, so no font or stylesheet loads with it; null when KaTeX
 * cannot read the TeX. `trust: false` refuses the commands that link, load a picture or set
 * attributes, and the size and expansion caps keep a formula from swallowing the page.
 */
export function mathMarkup(tex: string, display: boolean): string | null {
  try {
    return katex.renderToString(tex, {
      displayMode: display,
      output: "mathml",
      throwOnError: true,
      trust: false,
      strict: "ignore",
      maxSize: 50,
      maxExpand: 1000,
      // A fresh object per formula: KaTeX writes a formula's own `\gdef` into it.
      macros: {},
    });
  } catch {
    return null;
  }
}
