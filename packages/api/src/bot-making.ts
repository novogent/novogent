import { streamFrom } from "./live/stream";
import type { BotMakeStep } from "./schemas/bots";

/** Says which step of making a Bot starts now. */
export type MakeStepper = (step: BotMakeStep) => void;

/** A step that is nobody's to show, for a Bot made where no one follows its steps. */
export const unseen: MakeStepper = () => undefined;

type MakeEvent<Step, Saved> =
  | { type: "steps"; steps: Step[] }
  | { type: "step"; step: Step }
  | { type: "made"; saved: Saved };

/**
 * Makes a Bot or a workspace with `make` and yields `steps`, each step as `make` starts it, then
 * what was made; `make`'s failure ends the stream with its error. A person who leaves stops only
 * the events: it is still made to the end, so nothing half-made stays behind, and its list shows it.
 */
export async function* followMaking<Step extends string, Saved>(
  steps: readonly Step[],
  make: (at: (step: Step) => void) => Promise<Saved>,
  signal: AbortSignal | undefined,
): AsyncGenerator<MakeEvent<Step, Saved>> {
  type Told = MakeEvent<Step, Saved> | { type: "failed"; error: unknown };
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
