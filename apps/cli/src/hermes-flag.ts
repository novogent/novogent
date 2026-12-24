/**
 * `--hermes` names a value for `onboard` (`--hermes existing`) and stands alone for `update`, which
 * parseArgs cannot express for one option: a bare one is given the value `update` reads.
 */
export const withHermesValue = (argv: readonly string[]): string[] =>
  argv.map((arg, at) => {
    const next = argv[at + 1];
    return arg === "--hermes" && (next === undefined || next.startsWith("-"))
      ? "--hermes=update"
      : arg;
  });
