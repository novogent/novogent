// The web app's own Vite config with the smoke stack's dependency cache, so the
// stack's Vite never re-optimizes, or takes the process lock on, the cache of
// the maintainer's own dev server in apps/web/node_modules/.vite. It watches no
// files: other agents edit the shared checkout during a run, and each edit would
// reload the page a spec is waiting on.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import web from "../../../../apps/web/vite.config.ts";

const repository = fileURLToPath(new URL("../../../..", import.meta.url));

export default {
  ...web,
  root: resolve(repository, "apps/web"),
  // Two Vite servers on one cache would each clear what the other serves.
  cacheDir: resolve(
    repository,
    ".cache/smoke/vite",
    process.env.NOVOGENT_SMOKE_HERMES ?? "primary",
  ),
  server: { ...web.server, watch: null },
};
