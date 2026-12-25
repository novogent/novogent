import type { CARRY_REASONS, CarryStep } from "@novogent/db/schema/carry-on";

import { carryMark } from "../company/decision-mark";

type Reason = (typeof CARRY_REASONS)[number];

const STOPPED: Record<Reason, string> = {
  limit:
    "Your last turn in this chat stopped before it was finished: the model's usage limit ran out. The limit has ended or the model was changed, so go on with that work now.",
  restart:
    "Your last turn in this chat was cut off before it was finished: Hermes restarted. Go on with that work now.",
};

/** What the Bot reads as it goes on with a reply that stopped halfway, maybe after `step`. */
export const carryNote = (reason: Reason, step: CarryStep | null = null): string =>
  `${carryMark(reason)}
${STOPPED[reason]}
Look at the present state first: read what the conversation, the files and the task already hold, and do no step again that is already done. A step that reached somebody outside (an email, a message, a post, an order, a payment) may have gone through even when its result is missing here. Check whether it did before you repeat it, and if you cannot tell, ask the person instead of repeating it.${step ? ` Your last call, ${step.tool}, may be such a step.` : ""}
Then finish the reply the person is waiting for. Do not mention this note.`;
