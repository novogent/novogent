import { streamFrom } from "./live/stream";
import type { BotMakeEvent, BotMakeStep, BotSaved } from "./schemas/bots";

/** Says which step of making a Bot starts now. */
export type MakeStepper = (step: BotMakeStep) => void;

/** A step that is nobody's to show, for a Bot made where no one follows its steps. */
export const unseen: MakeStepper = () => undefined;

type Told = BotMakeEvent | { type: "failed"; error: unknown };

/**
 * Makes a Bot with `make` and yields `steps`, each step as `make` starts it, then the Bot made;
 * `make`'s failure ends the stream with its error. A person who leaves stops only the events: the
 * Bot is still made to the end, so no half-made profile stays behind, and the roster shows it.
 */
export async function* followMaking(
  steps: readonly BotMakeStep[],
  make: (at: MakeStepper) => Promise<BotSaved>,
  signal: AbortSignal | undefined,
): AsyncGenerator<BotMakeEvent> {
  const told: Told[] = [];
  let listener: ((event: Told) => void) | null = null;
  const tell = (event: Told) => (listener ? listener(event) : told.push(event));
  void make((step) => tell({ type: "step", step })).then(
    (saved) => tell({ type: "made", saved }),
    (error: unknown) => tell({ type: "failed", error }),
  );
  yield { type: "steps", steps: [...steps] };
  const events = streamFrom<Told>((next) => {
    listener = next;
    for (const event of told.splice(0)) next(event);
    return () => {
      listener = null;
    };
  }, signal);
  for await (const event of events) {
    if (event.type === "failed") throw event.error;
    yield event;
    if (event.type === "made") return;
  }
}
