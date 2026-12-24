// The code a closed frame draws with. Each part is large, so it loads when the first reply needs it.

/** Reads TeX as MathML, with the same KaTeX and limits as the web app. */
export const loadMath = async () => (await import("#frame-math")).mathMarkup;

/** Mermaid with Novogent's drawing around it, packed for `diagramPage`. */
export const loadDiagram = async () => (await import("#frame-diagram")).DIAGRAM_CODE;

/** The files of the fonts a Bot's page may set text in. */
export const loadFrameFonts = async () => (await import("#frame-fonts")).FRAME_FONTS;
