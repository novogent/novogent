import { z } from "zod";

import { carryOnDesk } from "../carry-on/start";
import type { Access } from "../access/access";
import { chatInput } from "../company/chat-input";
import type { CompanySource } from "../company/installations";
import { signedInProcedure } from "../index";
import { carryOnIdSchema } from "../schemas/carry-on";
import { personId } from "../schemas/person";

// A reply that stopped halfway in a chat with one Bot (rung 4: Hermes holds scheduled jobs at a
// usage limit but no chat's turn, so the server keeps the wait). The chat's own stream shows it.

const input = chatInput.extend({ id: carryOnIdSchema });
type SignedIn = CompanySource & { access: Access; session: { user: { id: string } } };

/** Whether the caller decides about what waits there: whoever's message it answers, or a manager. */
function decides(context: SignedIn, { botId, topic, id }: z.infer<typeof input>): boolean {
  const carry = carryOnDesk(context).current({ botId, topic: topic ?? null });
  if (carry?.id !== id) return false;
  return carry.by === personId(context.session.user.id) || context.access.may(botId, "manage");
}

export const carryOnRouter = {
  /**
   * Has the Bot go on with a reply that stopped halfway: when its limit ends while that is still
   * ahead, else at once. `now` does not wait, for after a change of the model. `started` is false
   * when it no longer waits there, is not the caller's to decide, or the Bot may not work now.
   */
  goOn: signedInProcedure
    .input(input.extend({ now: z.boolean().optional() }))
    .output(z.object({ started: z.boolean() }))
    .handler(async ({ context, input: { botId, topic, id, now } }) => ({
      started:
        decides(context, { botId, topic, id }) &&
        (await carryOnDesk(context).goOn({ botId, topic: topic ?? null }, id, now)),
    })),

  /** Ends the wait: the Bot does not go on by itself. `ended` is false as `started` is. */
  end: signedInProcedure
    .input(input)
    .output(z.object({ ended: z.boolean() }))
    .handler(async ({ context, input: { botId, topic, id } }) => ({
      ended:
        decides(context, { botId, topic, id }) &&
        (await carryOnDesk(context).end({ botId, topic: topic ?? null }, id)),
    })),
};
