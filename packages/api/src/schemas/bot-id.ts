// Kept free of zod so a route's search check can import it without pulling zod into the shell.

/** Technical name within one installation. Never used as a company identifier. */
export const PROFILE_NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** The tilde is safe in a route, outside Hermes's name alphabet and never a file extension. */
export const COMPANY_BOT_ID = /^b~[a-f0-9]{32}$/;

/** An incomplete or conflicting roster cannot nominate a substitute for the company main Bot. */
export function companyMain<T extends { isDefault: boolean }>(bots: readonly T[]): T | undefined {
  const marked = bots.filter((bot) => bot.isDefault);
  return marked.length === 1 ? marked[0] : undefined;
}
