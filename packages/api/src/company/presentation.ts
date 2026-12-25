import { sectionIdSchema } from "../schemas/section-id";
import { startersSchema } from "../schemas/starters";
import { hermesProfileSchema } from "@novogent/hermes";
import { z } from "zod";

import { botAvatarSchema, profileNameSchema } from "../schemas/bots";

export const BOT_MODE_KEY = "hermes-bots";
export const NOVOGENT_KEY = "novogent";

// The gateway also has paths, session references and third-party metadata. None may cross homes.
const presentation = z.object({
  [BOT_MODE_KEY]: z
    .object({
      title: z.string().nullish(),
      color: z.string().nullish(),
      sectionName: z.string().nullish(),
      sectionId: sectionIdSchema.nullish().catch(undefined),
    })
    .nullish(),
  [NOVOGENT_KEY]: z
    .object({
      hue: z.number().nullish(),
      template: z.string().nullish(),
      setup: z.literal("chat").optional().catch(undefined),
      avatar: botAvatarSchema.nullish().catch(undefined),
      image: z.number().nullish(),
      starters: startersSchema.nullish().catch(undefined),
    })
    .nullish(),
});
export const publicProfile = hermesProfileSchema
  .pick({
    display_name: true,
    description: true,
    model: true,
    has_avatar: true,
  })
  .extend({ name: profileNameSchema, ui_meta: presentation.nullish() });
