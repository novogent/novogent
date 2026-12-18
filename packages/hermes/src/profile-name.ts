/** Hermes profile names: lowercase letters, digits, "-" and "_"; never starting with "-". */
export const PROFILE_NAME = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** Refuses a name that is not a Hermes profile name before it reaches a command line or a URL. */
export function assertProfileName(name: string): void {
  if (!PROFILE_NAME.test(name)) {
    throw new Error(`Invalid Hermes profile name: ${JSON.stringify(name)}`);
  }
}
