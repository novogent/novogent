declare module "*.ttf" {
  const asset: number;
  export default asset;
}

/** Written by scripts/face-engine.mts: `packages/avatar`'s engine as one script for a web page. */
declare module "#face-engine" {
  export const FACE_ENGINE: string;
}

// Written by scripts/file-readers.mts from the web app's own packages, packed with gzip and base64.

declare module "#file-pdf" {
  export const READER_CODE: string;
  /** What reads the file beside the page that draws it. */
  export const WORKER_CODE: string;
}

declare module "#file-xlsx" {
  export const READER_CODE: string;
}

declare module "#file-docx" {
  export const READER_CODE: string;
}

// Written by scripts/frame-code.mts from the web app's own files.

declare module "#frame-math" {
  /** TeX as MathML, or null when it cannot be read. */
  export const mathMarkup: (tex: string, display: boolean) => string | null;
}

declare module "#frame-diagram" {
  /** A page's script that sets `NgDraw` with `drawDiagram`, packed with gzip and base64. */
  export const DIAGRAM_CODE: string;
}

declare module "#frame-fonts" {
  /** Each page font's files as base64, by family. */
  export const FRAME_FONTS: Record<string, { data: string; unicodeRange: string }[]>;
}
