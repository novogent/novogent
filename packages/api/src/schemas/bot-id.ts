// Kept free of zod so a route's search check can import it without pulling zod into the shell.

/** Hermes profile names, the Bot ids: lowercase letters, digits, "-" and "_", never starting with "-". */
export const BOT_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
