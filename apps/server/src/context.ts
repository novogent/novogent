import { frameKeyOf } from "@novogent/api/apps/frame";
import type { Context as ApiContext, ServerContext } from "@novogent/api/context";
import { trustedOriginsFor } from "@novogent/auth";
import type { Context as HonoContext } from "hono";

import { ENV } from "./env.server";
import { db, hermes, installations, signIn } from "./services";

// Web origins only: the app schemes (novogent://, exp://) never host a sign-in return page.
const webOrigins = trustedOriginsFor(ENV).filter((origin) => /^https?:\/\//.test(origin));

export type CreateContextOptions = {
  context: HonoContext;
};

/** What every procedure gets besides its caller: a person's request and a Bot's call alike. */
export const serverContext: ServerContext = {
  db,
  hermes,
  installations,
  trustedOrigins: webOrigins,
  ownerCodeRequired: Boolean(ENV.NOVOGENT_OWNER_CODE),
  hookPort: ENV.NOVOGENT_HOOK_PORT,
  serverPort: ENV.PORT,
  ...(ENV.NOVOGENT_HOME ? { installation: ENV.NOVOGENT_HOME } : {}),
  ...(ENV.NOVOGENT_TEMPLATES_DIR ? { templatesDir: ENV.NOVOGENT_TEMPLATES_DIR } : {}),
  frameKey: frameKeyOf(ENV.BETTER_AUTH_SECRET),
};

export async function createContext({ context }: CreateContextOptions): Promise<ApiContext> {
  const session = await signIn.getSession(context.req.raw.headers);
  return { ...serverContext, session };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
