import { memo, useEffect, useState } from "react";

type MathModule = typeof import("@/lib/math");

// KaTeX loads the first time a reply has maths; each formula is drawn once and kept, so a reply
// that streams or scrolls back does not draw it again.
let loading: Promise<MathModule> | null = null;
const drawn = new Map<string, string | null>();
const KEEP = 500;

function draw(module: MathModule, key: string, tex: string, display: boolean): string | null {
  if (drawn.size >= KEEP) drawn.clear();
  const markup = module.mathMarkup(tex, display);
  drawn.set(key, markup);
  return markup;
}

/**
 * A formula from a reply, drawn as MathML, which screen readers read as maths. Until KaTeX loads,
 * and when it cannot read the TeX, the TeX shows as written.
 */
export const MathView = memo(function MathView({
  tex,
  display,
}: {
  tex: string;
  display: boolean;
}) {
  const key = `${display ? "d" : "i"}:${tex}`;
  const [markup, setMarkup] = useState(() => drawn.get(key));
  useEffect(() => {
    if (drawn.has(key)) {
      setMarkup(drawn.get(key));
      return;
    }
    let live = true;
    loading ??= import("@/lib/math");
    void loading.then(
      (module) => {
        const result = draw(module, key, tex, display);
        if (live) setMarkup(result);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [key, tex, display]);

  if (!markup)
    return display ? (
      <pre
        tabIndex={0}
        className="overflow-x-auto rounded-xl bg-sunken px-4 py-3 font-mono text-footnote whitespace-pre-wrap"
      >
        {tex}
      </pre>
    ) : (
      <code className="rounded-sm bg-fill-2 px-1 py-px font-mono text-[0.875em]">{tex}</code>
    );
  // KaTeX writes this markup from the TeX itself, with trust off; no text a Bot wrote passes into
  // it as markup.
  return display ? (
    <div
      data-math
      tabIndex={0}
      className="overflow-x-auto py-1 text-center text-[1.1em]"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  ) : (
    <span data-math dangerouslySetInnerHTML={{ __html: markup }} />
  );
});
