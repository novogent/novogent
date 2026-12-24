/** Playwright's options that take their value as the next argument. */
const VALUED = /^(-c|--config|-g|--grep|-gv|--grep-invert|--project|--max-failures|--timeout)$/;
/** Options that narrow a run without naming a spec file. */
const NARROWS = /^(-g|--grep|--last-failed|--only-changed|--list|--help)(=|$)/;

export interface SmokeArguments {
  readonly config: string;
  readonly options: string[];
  /** The spec files or `file:line`s the run names. */
  readonly filters: string[];
}

/** Reads the arguments of `pnpm smoke` that go on to `playwright test`. */
export function readArguments(args: readonly string[]): SmokeArguments {
  const options: string[] = [];
  const filters: string[] = [];
  let config = "playwright.config.ts";
  for (let at = 0; at < args.length; at += 1) {
    const arg = args[at] ?? "";
    if (VALUED.test(arg)) {
      const value = args[(at += 1)] ?? "";
      options.push(arg, value);
      if (arg === "-c" || arg === "--config") config = value;
    } else if (arg.startsWith("-")) {
      options.push(arg);
      if (arg.startsWith("--config=")) config = arg.slice("--config=".length);
    } else filters.push(arg);
  }
  return { config, options, filters };
}

/** The configs with specs for many parts of the product; the others hold one subject each. */
export const MANY_SPECS = ["playwright.config.ts", "desktop.config.ts"];

/** Whether these arguments would run every spec of a config that has many. */
export function runsEverything(args: readonly string[]): boolean {
  const { config, options, filters } = readArguments(args);
  return (
    MANY_SPECS.includes(config) &&
    filters.length === 0 &&
    !options.some((option) => NARROWS.test(option))
  );
}
