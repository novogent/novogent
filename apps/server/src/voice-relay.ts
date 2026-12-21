import { botIdSchema } from "@novogent/api/schemas/bots";

import { relayMedia } from "./media-relay";
import { socketRoute } from "./sockets";

export const voiceRoute = socketRoute({
  requireOrigin: true,
  prefix: "/voice/",
  parse: (rest) => {
    const botId = botIdSchema.safeParse(rest);
    return botId.success ? botId.data : null;
  },
  serve: (browser, target, person) => relayMedia(browser, person, target),
});
