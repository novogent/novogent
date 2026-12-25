import { frameKeyOf } from "@novogent/api/apps/frame";
import type { Context as ApiContext, ServerContext, WorkspaceManager } from "@novogent/api/context";
import { trustedOriginsFor } from "@novogent/auth";
import type { Context as HonoContext } from "hono";

import { firstCompanyData } from "@novogent/installer/company-data";
import type { Services } from "./services";

export function workspaceContext({
  env: ENV,
  db,
  hermes,
  installations,
  signIn,
  recentLog,
}: Services) {
  // Web origins only: the app schemes (novogent://, exp://) never host a sign-in return page.
  const webOrigins = trustedOriginsFor(ENV).filter((origin) => /^https?:\/\//.test(origin));

  const dataFolder = ENV.NOVOGENT_HOME ? firstCompanyData(ENV.NOVOGENT_HOME) : null;

  /** What every procedure gets besides its caller: a person's request and a Bot's call alike. */
  const serverContext: ServerContext = {
    db,
    recentLog,
    hermes,
    installations,
    trustedOrigins: webOrigins,
    ownerCodeRequired: Boolean(ENV.NOVOGENT_OWNER_CODE),
    hookPort: ENV.NOVOGENT_HOOK_PORT,
    serverPort: ENV.PORT,
    ...(ENV.NOVOGENT_HOME ? { installation: ENV.NOVOGENT_HOME } : {}),
    ...(dataFolder ? { dataFolder } : {}),
    ...(ENV.NOVOGENT_TEMPLATES_DIR ? { templatesDir: ENV.NOVOGENT_TEMPLATES_DIR } : {}),
    frameKey: frameKeyOf(ENV.BETTER_AUTH_SECRET),
  };

  async function createContext(
    context: HonoContext,
    workspaces?: WorkspaceManager,
  ): Promise<ApiContext> {
    const session = await signIn.getSession(context.req.raw.headers);
    return { ...serverContext, session, workspaces };
  }
  return { serverContext, createContext };
}
