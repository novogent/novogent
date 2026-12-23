import { useCallback, useEffect, useRef, useState } from "react";

import type { StepState } from "@/components/step-list";

/** How far making a Bot or a workspace has come, from the server's steps. */
export interface Making<Subject, Step extends string> {
  /** What is being made, as the screen draws it before the server has it. */
  subject: Subject;
  steps: readonly Step[];
  /** The step running now; null before the first and once it is made. */
  step: Step | null;
  made: boolean;
}

type MakeEvent<Step, Saved> =
  | { type: "steps"; steps: Step[] }
  | { type: "step"; step: Step }
  | { type: "made"; saved: Saved };

/**
 * Follows one thing being made: `make` reads the steps the server streams and resolves with what
 * was made, or null when the page left first (the server makes it to the end anyway). A failure
 * clears the screen and throws the server's error.
 */
export function useMaking<Subject, Step extends string, Saved>() {
  const [making, setMaking] = useState<Making<Subject, Step> | null>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const make = useCallback(
    async (
      subject: Subject,
      start: (signal: AbortSignal) => Promise<AsyncIterable<MakeEvent<Step, Saved>>>,
    ): Promise<Saved | null> => {
      if (running.current) return null;
      const controller = new AbortController();
      running.current = controller;
      setMaking({ subject, steps: [], step: null, made: false });
      try {
        for await (const event of await start(controller.signal)) {
          if (event.type === "steps") setMaking((now) => now && { ...now, steps: event.steps });
          else if (event.type === "step") setMaking((now) => now && { ...now, step: event.step });
          else {
            setMaking((now) => now && { ...now, step: null, made: true });
            return event.saved;
          }
        }
        throw new Error("The server stopped before it was made.");
      } catch (error) {
        if (controller.signal.aborted) return null;
        setMaking(null);
        throw error;
      } finally {
        running.current = null;
      }
    },
    [],
  );

  return { making, make };
}

/** The steps as `StepList` rows: those before the running one are done. */
export function stepRows<Step extends string>(
  { steps, step, made }: Making<unknown, Step>,
  label: (step: Step) => string,
): { id: Step; label: string; state: StepState }[] {
  const at = step === null ? -1 : steps.indexOf(step);
  return steps.map((id, index) => ({
    id,
    label: label(id),
    state: made || index < at ? "done" : index === at ? "now" : "next",
  }));
}
