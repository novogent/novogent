import { createAuth } from "@novogent/auth";

import { ENV } from "./env.server";
import { db } from "./services";

/** The better-auth instance `pnpm auth:generate` reads the account tables from; the server runs `signIn`. */
export const auth = createAuth(ENV, db);
