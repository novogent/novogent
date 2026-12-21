/** An app's name, as its address and its records name it: lower case words joined by dashes. */
export const APP_NAME_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const APP_NAME_MAX = 40;
export const APP_NAME_MIN = 2;

/** A path below an app's address: segments of letters, digits and `_~.-`, none led by a dot. */
export const APP_PATH =
  /^(?:[A-Za-z0-9_~-][A-Za-z0-9._~-]*(?:\/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*)?$/;
export const APP_PATH_MAX = 200;
