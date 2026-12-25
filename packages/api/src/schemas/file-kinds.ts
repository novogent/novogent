// What a file is by its name: the groups the Files page filters by (the server turns a group into
// the extensions its walk keeps) and each file's icon in a chat or a list. Kept free of zod so a
// client imports it without the schemas.

/** The groups of files a person filters by; anything else is `other`. */
export const FILE_CATEGORIES = [
  "document",
  "sheet",
  "slides",
  "image",
  "audio",
  "video",
  "code",
  "archive",
] as const;

export type FileCategory = (typeof FILE_CATEGORIES)[number] | "other";

const EXTENSIONS: Record<(typeof FILE_CATEGORIES)[number], readonly string[]> = {
  document: ["pdf", "docx", "doc", "odt", "rtf", "txt", "md", "markdown", "epub", "pages"],
  sheet: ["csv", "tsv", "xlsx", "xlsm", "xls", "ods", "numbers"],
  slides: ["pptx", "ppt", "odp", "key"],
  image: ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "tif", "tiff", "svg", "heic", "ico"],
  audio: ["mp3", "m2a", "wav", "ogg", "oga", "opus", "m4a", "aac", "flac", "weba"],
  video: ["mp4", "m4v", "mov", "avi", "mkv", "webm", "ogv", "3gp"],
  code: [
    "json",
    "jsonl",
    "xml",
    "yaml",
    "yml",
    "toml",
    "ini",
    "html",
    "htm",
    "css",
    "js",
    "mjs",
    "cjs",
    "jsx",
    "ts",
    "tsx",
    "py",
    "ipynb",
    "rb",
    "go",
    "rs",
    "java",
    "kt",
    "swift",
    "c",
    "h",
    "cpp",
    "hpp",
    "cs",
    "php",
    "sh",
    "sql",
    "log",
    "geojson",
    "kml",
    "gpx",
  ],
  archive: ["zip", "tar", "gz", "tgz", "bz2", "xz", "7z", "rar"],
};

const CATEGORY_OF = new Map<string, FileCategory>(
  FILE_CATEGORIES.flatMap((category) => EXTENSIONS[category].map((ext) => [ext, category])),
);

/** A name's extension in lower case without the dot; "" when it has none (a leading dot is none). */
export function extensionOf(name: string): string {
  const base = name.slice(name.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

/** The group a file belongs to by its name. */
export const fileCategory = (name: string): FileCategory =>
  CATEGORY_OF.get(extensionOf(name)) ?? "other";

/**
 * The extensions a walk keeps for a group: `only` lists them, `except` lists every known one, so
 * `other` is whatever no group claims.
 */
export function categoryExtensions(category: FileCategory): {
  only: readonly string[];
  except: readonly string[];
} {
  return category === "other"
    ? { only: [], except: [...CATEGORY_OF.keys()] }
    : { only: EXTENSIONS[category], except: [] };
}

/** The slides of one file that are drawn; a longer deck shows this many. */
export const SLIDES_MAX = 100;
