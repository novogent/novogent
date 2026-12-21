import { sharedCompanions } from "@novogent/installer/repair";
import { ORPCError } from "@orpc/server";

import { toBot } from "../bot-record";
import type { Context } from "../context";
import type { MaintenanceRisk } from "../schemas/settings";
import { runHealthAction } from "./ability-dispatch";
import { savedRoster } from "./bindings";
import { maintenanceResources } from "./health-actions";
import { companyHomes, type CompanySource } from "./installations";

type Source = CompanySource & Pick<Context, "installation">;

/** An installation with an unknown resource set cannot be assumed independent during a restart. */
export async function maintenanceRisk(source: Source): Promise<MaintenanceRisk> {
  const local = source.installation ? sharedCompanions(source.installation) : [];
  const homes = (await companyHomes(source.db)).filter((home) => !home.primary);
  const impacts: MaintenanceRisk = [];
  if (homes.length) {
    const own = await source
      .hermes()
      .then((hub) => maintenanceResources(hub.install))
      .catch(() => null);
    await Promise.all(
      homes.map(async (home) => {
        const result =
          own && home.target
            ? await runHealthAction(source, home.target, { op: "resources" }).catch(() => null)
            : null;
        const resources = result?.op === "resources" ? result.value : null;
        if (own && resources && !own.some((key) => resources.includes(key))) return;
        const roster = await savedRoster(source.db, home.id);
        impacts.push({
          machine: home.label,
          bots: roster?.bots.map((bot) => toBot(bot).name) ?? [],
          unknown: !own || !resources,
        });
      }),
    );
  }
  for (const label of local) {
    if (!impacts.some((entry) => entry.machine === label))
      impacts.push({
        machine: label === "unknown" ? null : label,
        bots: [],
        unknown: label === "unknown",
      });
  }
  return impacts.sort((a, b) => (a.machine ?? "").localeCompare(b.machine ?? ""));
}

export async function maintenanceInfo<T extends object>(source: Source, info: Promise<T>) {
  const [result, risk] = await Promise.all([info, maintenanceRisk(source)]);
  return risk.length ? { ...result, risk } : result;
}

export async function requireIndependent(source: Source) {
  if ((await maintenanceRisk(source)).length) throw new ORPCError("CONFLICT");
}
