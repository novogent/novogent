// The web app's own Vite config with the smoke stack's dependency cache, so the
// stack's Vite never re-optimizes, or takes the process lock on, the cache of
// the maintainer's own dev server in apps/web/node_modules/.vite.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import web from "../../../../apps/web/vite.config.ts";

const repository = fileURLToPath(new URL("../../../..", import.meta.url));

export default {
  ...web,
  root: resolve(repository, "apps/web"),
  cacheDir: resolve(repository, ".cache/smoke/vite"),
};
