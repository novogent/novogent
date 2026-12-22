# Trace architectural validator diagnostics

1. Inspect the validator manifest ([package.json](../../../../../tooling/validate/package.json)), its CLI (`tooling/validate/src/cli.ts`), runner and check registry (`tooling/validate/src/checks`). Confirm the requested ID exists and actually runs. A typo that selects no detector cannot prove compliance.
2. Check scope precisely. `pnpm validate:staged` selects staged filenames; confirm in the runner whether it reads the index or the working tree before treating a clean staged run as proof of the committed content. Cross-file detectors can search beyond the selected target and may read a different revision, so compare their references with the working-tree declarations when unstaged changes exist.
3. Check severity selection and baselines. Confirm which severities the default run selects and whether a check keeps a shrink-only baseline; a baselined occurrence is silent by design, so a clean run does not say the pattern is absent.
4. For a focused diagnostic, run the validator through the root entry point with explicit targets after rereading the current CLI usage. Keep required final gates separate from a focused run.

| Validator ID | What it protects | Limit to remember |
| --- | --- | --- |
| `hermes-server-only` | Only the server and the API routers it hosts import `@novogent/hermes` (AGENTS.md "Only the server talks to Hermes"). | An import the detector cannot resolve (a computed path, a re-export through an unscanned file) needs a consumer trace. |
| `core-platform-free` | `packages/core` imports no React Native, DOM, Node or server code ("One API for every client"). | Platform behavior reached through an injected dependency is not an import; read what the platform adapters provide. |
| `client-bundle-purity` | A client never pulls a server-only import into its bundle. | It reasons over import chains, not over the built bundle; a measured bundle is `pnpm perf:check`. |
| `hardcoded-user-text` | Client markup holds no literal user-facing text ("No literal UI text"). | Text assembled from variables or produced outside markup needs a read; Bot-facing English text is exempt by rule. |
| `translation-key-resolution` | Every statically resolvable translation key exists in the English catalog. | A key built at run time is not resolved; the other language is covered by `locale-parity`, not here. |
| `locale-parity` | Every catalog key exists in both Turkish and English, and every language keeps a text's variables. | It compares key sets, not the quality or meaning of the translation, and lets a language translated in batches lack keys (`pnpm i18n status` names them). |
| `physical-direction` | Client classes name logical sides, not left and right. | It reads class names: an inline `left` style and geometry computed in code are not covered. |
| `reader-clock-bypass` | Client code formats and splits times on the reader's clock, not the device's. | It does not read `toLocaleString`, options passed as a variable, or scripts held in strings. |
| `design-token-bypass` | Client code outside the token owners uses no raw colour literal or palette utility class ("Design comes from the tokens"). | Spacing, radius and motion bypasses beyond its patterns remain judgment; inspect the rendered result for those. |
| `banned-imports` | Refused packages and import paths stay out of the workspace. | It names imports, not behavior; a banned capability reimplemented locally passes. |

5. Read the relevant fixture before changing a detector. Construct a minimal positive and negative case that preserves the intended protection when a false positive is confirmed.
6. Explain whether the finding is a source defect, unsupported syntax, missing connection, or proof gap. Do not add suppressions, weaker schemas, or removal solely to obtain a green run. A read-only diagnostic request ends with findings and proposed checks.

Report actual target, active check ID, emitted severity, result, and detector limits. Use consumer tests and required runtime evidence for claims that static analysis cannot establish.
