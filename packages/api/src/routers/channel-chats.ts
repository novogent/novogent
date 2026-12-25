import { ORPCError } from "@orpc/server";
import { z } from "zod";

import {
  ChatNotYours,
  listChannelChats,
  NoSuchChat,
  readChannelChat,
  searchChannelChats,
} from "../company/channel-chats";
import { signedInProcedure } from "../index";
import {
  channelChatsSchema,
  channelFindSchema,
  channelPageSchema,
  listChatsInputSchema,
  readChatInputSchema,
  searchChatsInputSchema,
} from "../schemas/channel-chats";

// What people write to a Bot in messaging apps, to read only (ADR-029). A person reads it on their
// own device and never a Bot, whose transcript would carry the words into another conversation.

export const channelChatsRouter = {
  /** The conversations the reader may open; empty for somebody who may read none. */
  list: signedInProcedure
    .input(listChatsInputSchema)
    .output(channelChatsSchema)
    .handler(({ context, input }) =>
      listChannelChats(context, { ...input, userId: context.session.user.id }),
    ),

  /** One conversation with its latest messages; `cursor` reads the older ones. */
  read: signedInProcedure
    .input(readChatInputSchema)
    .output(channelPageSchema)
    .errors({ GONE: { status: 410, message: "This conversation is no longer stored." } })
    .handler(async ({ context, input, errors }) => {
      try {
        return await readChannelChat(context, { ...input, userId: context.session.user.id });
      } catch (error) {
        if (error instanceof NoSuchChat) throw errors.GONE();
        if (error instanceof ChatNotYours) throw new ORPCError("FORBIDDEN");
        throw error;
      }
    }),

  /** Searches these conversations alone; the search across chats never finds them. */
  search: signedInProcedure
    .input(searchChatsInputSchema)
    .output(z.object({ found: z.array(channelFindSchema) }))
    .handler(async ({ context, input }) => ({
      found: await searchChannelChats(context, { ...input, userId: context.session.user.id }),
    })),
};
