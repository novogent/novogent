import type { AppRouterClient } from "@novogent/api/routers/index";
import { APP_ORIGIN } from "@novogent/api/schemas/live-socket";
import { cookieHeader } from "@novogent/core/cookies";
import { listsDevice } from "@novogent/core/notifications";
import { createORPCClient } from "@orpc/client";
import { z } from "zod";

import { doorOf } from "@/lib/address";
import { requestLink } from "@/lib/server";
import { knownWorkspace, sessionOf } from "@/lib/workspaces";

const pressSchema = z.object({
  workspace: z.string(),
  href: z.string(),
  /** Missing on a note the phone wrote itself. */
  device: z.string().optional(),
  action: z.string().min(1),
  decision: z.string().optional(),
  call: z.string().optional(),
});

/**
 * Answers from a note's button as the person signed in to its workspace, with no screen and maybe
 * with the app closed. Resolves whether the server took the answer; a second one it does not take.
 */
export async function answerNote(press: unknown): Promise<boolean> {
  const read = pressSchema.safeParse(press);
  if (!read.success) return false;
  const { device, action, decision, call, href } = read.data;
  try {
    const workspace = knownWorkspace(read.data.workspace);
    const cookie = workspace && (await sessionOf(workspace.id));
    if (!cookie) return false;
    const client: AppRouterClient = createORPCClient(
      requestLink(doorOf(workspace).wait, {
        headers: () => ({ cookie: cookieHeader(cookie), origin: APP_ORIGIN }),
      }),
    );
    if (device && !(await listsDevice(client, device))) return false;
    if (call) {
      if (action !== "notAsked") return false;
      await client.notifications.setBot({ botId: call, callsWhenAsked: false });
      return true;
    }
    if (!decision || href !== `/company/decisions/${encodeURIComponent(decision)}`) return false;
    await client.company.answer({
      id: decision,
      choice: action,
      via: "notification",
      ...(device ? { notificationDevice: device } : {}),
    });
    return true;
  } catch {
    return false;
  }
}
