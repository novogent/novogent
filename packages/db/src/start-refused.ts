/**
 * A start stopped to keep the company's data safe. Its message tells the owner in plain words what
 * happened and what to do, so whoever prints it leaves the stack out. Told by its name: the command
 * and the server it loads are bundled apart, each with its own copy of this class.
 */
export class StartRefused extends Error {
  override name = "StartRefused";
}

export const isStartRefused = (error: unknown): error is Error =>
  error instanceof Error && error.name === "StartRefused";
