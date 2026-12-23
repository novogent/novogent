import type { Database } from "@novogent/db";
import { hermesStatus } from "@novogent/hermes";

import { cardDesk } from "../company/cards";
import type { CompanySource } from "../company/installations";
import type { Context } from "../context";
import { hermesUpdating } from "../hermes-update";
import { UpdateDesk } from "./desk";
import { tellOwners } from "./tell";

type Source = CompanySource & Pick<Context, "installation">;

/** Every workspace this server runs, so an update waits for the Bots of all of them. */
const workspaces = new Set<Source>();
const desks = new WeakMap<Database, UpdateDesk>();

// @allow-console
const logError = (line: string) => console.error(line);

/** Whether a turn is in flight; a Hermes that does not answer has none an update could disturb. */
async function working(): Promise<boolean> {
  const busy = await Promise.all(
    [...workspaces].map(async (source) => {
      try {
        return (await hermesStatus.readStatus(await source.hermes())).gateway_busy === true;
      } catch {
        return false;
      }
    }),
  );
  return busy.includes(true);
}

/** The desk of Novogent's own updates for this server, made on first use. */
export function updateDesk(context: Source, log = logError): UpdateDesk {
  let desk = desks.get(context.db);
  if (!desk) {
    const { db, hermes, installations, installation } = context;
    const source = { db, hermes, ...(installations ? { installations } : {}) };
    desk = new UpdateDesk({
      db,
      home: installation,
      working,
      hermesUpdating,
      tell: (news, language) => tellOwners(source, news, language),
      withdraw: (cards) => cardDesk(source).withdraw(cards),
      log,
    });
    desks.set(db, desk);
  }
  return desk;
}

/** Looks after updates while the workspace is open; returns the stop. */
export function followReleases(context: Source, log: (line: string) => void): () => void {
  workspaces.add(context);
  const desk = updateDesk(context, log);
  desk.start();
  return () => {
    workspaces.delete(context);
    desk.stop();
  };
}
