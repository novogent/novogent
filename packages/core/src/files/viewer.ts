import { extensionOf } from "@novogent/api/schemas/file-kinds";

/** How the Files page shows a file in place. */
export type FileViewer =
  | "pdf"
  | "image"
  | "svg"
  | "audio"
  | "video"
  | "markdown"
  | "csv"
  | "xlsx"
  | "docx"
  /** Drawn by the server as one page for each slide. */
  | "slides"
  | "html"
  | "json"
  | "code"
  | "text"
  | "other";

const BY_EXTENSION: Record<string, FileViewer> = {
  pdf: "pdf",
  md: "markdown",
  markdown: "markdown",
  csv: "csv",
  tsv: "csv",
  xlsx: "xlsx",
  xlsm: "xlsx",
  docx: "docx",
  pptx: "slides",
  ppt: "slides",
  odp: "slides",
  html: "html",
  htm: "html",
  json: "json",
  svg: "svg",
  txt: "text",
  log: "text",
};

// What the server's file route serves with a type a browser plays or draws (packages/api files/raw.ts).
for (const ext of ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp"]) BY_EXTENSION[ext] = "image";
for (const ext of ["mp3", "m4a", "aac", "ogg", "oga", "opus", "wav", "flac", "weba"])
  BY_EXTENSION[ext] = "audio";
for (const ext of ["mp4", "m4v", "webm", "ogv", "mov"]) BY_EXTENSION[ext] = "video";
for (const ext of (
  "jsonl yaml yml toml ini xml css js mjs cjs jsx ts tsx py rb go rs java kt swift c h cpp hpp " +
  "cs php sh sql geojson kml gpx"
).split(" "))
  BY_EXTENSION[ext] = "code";

/** The viewer a file opens in, by its name. */
export const viewerOf = (name: string): FileViewer => BY_EXTENSION[extensionOf(name)] ?? "other";

const MB = 1024 * 1024;

/** The largest file each viewer opens in place; a larger one is opened or downloaded instead. */
export const VIEW_LIMIT: Record<FileViewer, number> = {
  pdf: 100 * MB,
  image: 50 * MB,
  svg: 5 * MB,
  audio: Number.POSITIVE_INFINITY,
  video: Number.POSITIVE_INFINITY,
  markdown: 5 * MB,
  csv: 60 * MB,
  xlsx: 30 * MB,
  docx: 30 * MB,
  slides: 50 * MB,
  html: 5 * MB,
  json: 5 * MB,
  code: 5 * MB,
  text: 5 * MB,
  other: 0,
};

/** Viewers a newer version takes over in place; any other would jump, so it waits to be asked. */
export const UPDATES_IN_PLACE: ReadonlySet<FileViewer> = new Set([
  "text",
  "markdown",
  "json",
  "code",
]);

/** Viewers whose file a person edits as text in place. */
export const TEXT_EDITABLE: ReadonlySet<FileViewer> = new Set([
  "text",
  "markdown",
  "csv",
  "json",
  "code",
  "html",
]);
