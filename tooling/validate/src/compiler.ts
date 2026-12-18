import { createRequire, enableCompileCache } from "node:module";

import type * as TS from "typescript";

// The edit hook runs the validator after every write and expects about half a second. An ESM
// import of the 9 MB CommonJS compiler makes Node lex it for named exports and costs about three
// times as much as `require` with the on-disk compile cache, so every module takes the compiler
// API from here and its types from `import type * as TS from "typescript"`.
enableCompileCache();

/** The TypeScript compiler API (parser, AST guards, config parsing). */
const ts = createRequire(import.meta.url)("typescript") as typeof TS;

export default ts;
