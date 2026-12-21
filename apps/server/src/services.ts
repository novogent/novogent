import { CompanyHermes } from "@novogent/api/company/installations";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { createSignIn } from "@novogent/auth";
import { createDb } from "@novogent/db";
import { HermesHub } from "@novogent/hermes";

import type { CoercedEnvSchema } from "./env";

export function createServices(
  env: CoercedEnvSchema,
  write: (line: string) => void,
  shared: () => boolean,
) {
  const lines: string[] = [];
  const recentLog = () => (shared() ? lines.slice() : undefined);
  const log = (line: string) => {
    lines.push(line.slice(0, 4096));
    if (lines.length > 200) lines.shift();
    write(line);
  };
  const db = createDb(env);
  const signIn = createSignIn(env, db);

  const installations = new CompanyHermes(db, () =>
    HermesHub.fromEnv(env, {
      client: { name: "novogent", version: NOVOGENT_VERSION },
      cwd: env.NOVOGENT_WORKSPACE || undefined,
      log,
    }),
  );

  return { env, db, signIn, installations, hermes: installations.resolve, log, recentLog };
}

export type Services = ReturnType<typeof createServices>;
