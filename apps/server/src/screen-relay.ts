import { botIdSchema } from "@novogent/api/schemas/bots";
import { viewerKeySchema } from "@novogent/api/schemas/computer";
import { relayMedia } from "./media-relay";
import { socketRoute } from "./sockets";

export const screenRoute = socketRoute({
  requireOrigin: true,
  prefix: "/screen/",
  parse: (rest, query) => {
    const botId = botIdSchema.safeParse(rest);
    const viewerKey = viewerKeySchema.safeParse(query.get("viewer"));
    return botId.success && viewerKey.success
      ? { botId: botId.data, viewerKey: viewerKey.data }
      : null;
  },
  serve: (browser, target, person) => relayMedia(browser, person, target.botId, target.viewerKey),
});
