// The web app's own Vite config with a dependency cache of the company's own (scripts/dev/company.mjs),
// so its Vite never re-optimizes, or takes the lock on, the first company's cache in
// apps/web/node_modules/.vite.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import web from "../../apps/web/vite.config.ts";

const repository = fileURLToPath(new URL("../..", import.meta.url));

export default {
  ...web,
  root: resolve(repository, "apps/web"),
  cacheDir: process.env.NOVOGENT_VITE_CACHE ?? resolve(repository, ".cache/companies/vite"),
};
