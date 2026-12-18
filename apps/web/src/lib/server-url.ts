/**
 * The origin the app calls the server at: the address it was opened at. An installed server serves
 * the app itself, and in development Vite forwards the server's paths to `VITE_SERVER_URL`
 * (vite.config.ts), so the app works at every address the server trusts.
 */
export const SERVER_URL = window.location.origin.replace(/\/$/, "");
