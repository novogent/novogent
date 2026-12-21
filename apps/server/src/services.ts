import { CompanyHermes } from "@novogent/api/company/installations";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { createSignIn } from "@novogent/auth";
import { createDb } from "@novogent/db";
import { HermesHub } from "@novogent/hermes";

import { ENV } from "./env.server";

export const db = createDb(ENV);
export const signIn = createSignIn(ENV, db);

const installations = new CompanyHermes(db, () =>
  HermesHub.fromEnv(ENV, {
    client: { name: "novogent", version: NOVOGENT_VERSION },
    cwd: ENV.NOVOGENT_WORKSPACE || undefined,
    log: (line) => console.log(line),
  }),
);

export const hermes = installations.resolve;
export const closeHermes = () => installations.close();
