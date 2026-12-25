import type { AppRouterClient } from "@novogent/api/routers/index";
import { cookieHeader } from "@novogent/core/cookies";
import { listsDevice } from "@novogent/core/notifications";
import { createORPCClient } from "@orpc/client";
import { z } from "zod";

import { Progress } from "@/modules/progress";

import { doorOf } from "./address";
import { requestLink } from "./server";
import { knownWorkspace, sessionOf } from "./workspaces";

const pressSchema = z.object({
  workspace: z.string(),
  tag: z.string(),
  device: z.string().min(1),
  bot: z.string().min(1),
  /** Empty for the Bot Chat. */
  topic: z.string(),
});

/** Stops the reply as the person signed in to its workspace; resolves whether the server took it. */
async function stop({ workspace, device, bot, topic }: z.infer<typeof pressSchema>) {
  const known = knownWorkspace(workspace);
  const cookie = known && (await sessionOf(known.id));
  if (!cookie) return false;
  const client: AppRouterClient = createORPCClient(
    requestLink(doorOf(known).wait, { headers: () => ({ cookie: cookieHeader(cookie) }) }),
  );
  if (!(await listsDevice(client, device))) return false;
  // `stopped` is false for a reply that ended by itself meanwhile, whose line is over as well.
  await client.bots.stop({ botId: bot, ...(topic ? { topic } : {}) });
  return true;
}

/**
 * Runs the Stop of a progress line with no screen, maybe while the app is closed; StopService in
 * `modules/progress` starts it by the name `index.ts` gives it.
 */
export async function stopWork(press: unknown): Promise<void> {
  const read = pressSchema.safeParse(press);
  if (read.success) Progress?.settle(read.data.tag, await stop(read.data).catch(() => false));
}
