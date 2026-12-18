// Kept free of zod so a route's search check can import it without pulling zod into the shell.

/** The longest path the working folder takes. */
export const FOLDER_PATH_MAX = 4096;

/** A "/"-separated path inside the working folder: relative, with no ".." and no backslash. */
export const isFolderPath = (path: string) =>
  path.length <= FOLDER_PATH_MAX &&
  !path.startsWith("/") &&
  !path.includes("\\") &&
  !path.includes("\0") &&
  path.split("/").every((part) => part !== "..");
