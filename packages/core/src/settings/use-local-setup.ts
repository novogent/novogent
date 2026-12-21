import type { AppRouterClient } from "@novogent/api/routers/index";
import type { LocalModelsOverview } from "@novogent/api/schemas/local-models";
import { useCallback, useEffect, useRef, useState } from "react";

import { nextStep, type SetupIntent } from "./local-models";

export interface LocalSetup {
  /** The model being set up from this screen, while steps remain. */
  intent: SetupIntent | null;
  /** True while a step's request is on its way. */
  busy: boolean;
  /** The last step Hermes refused, by the API's error code. */
  refusal: string | null;
  /** Sets a model up: the engine if it is missing, the download, then the switch when asked. */
  begin: (intent: SetupIntent) => void;
  forget: () => void;
}

const codeOf = (error: unknown): string =>
  error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code
    : "UNKNOWN";

/**
 * Carries one setup through its steps for any React client as `overview` changes. Each step is a
 * Hermes job that outlives the screen; a reload drops only the plan, and the screen then offers the
 * remaining step as its own button. `refresh` rereads the overview after a step starts.
 */
export function useLocalSetup(
  client: AppRouterClient,
  home: string,
  overview: LocalModelsOverview | undefined,
  refresh: () => void,
): LocalSetup {
  const [intent, setIntent] = useState<SetupIntent | null>(null);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (!intent || !overview || busy) return;
    const step = nextStep(intent, overview);
    if (step.kind === "done" || step.kind === "stopped") {
      setIntent(null);
      sent.current = null;
      return;
    }
    if (step.kind === "wait") return;
    // One request per step: the overview that follows a request may not show its job yet.
    const key = JSON.stringify(step);
    if (sent.current === key) return;
    sent.current = key;
    setBusy(true);
    const request =
      step.kind === "installEngine"
        ? client.localModels.installEngine({ home })
        : step.kind === "download"
          ? client.localModels.download({ home, modelId: step.modelId })
          : client.localModels.use({ home, variant: step.variant });
    request
      .then(() => refresh())
      .catch((error: unknown) => {
        setRefusal(codeOf(error));
        setIntent(null);
        sent.current = null;
      })
      .finally(() => setBusy(false));
  }, [intent, overview, busy, client, home, refresh]);

  const begin = useCallback((next: SetupIntent) => {
    sent.current = null;
    setRefusal(null);
    setIntent(next);
  }, []);

  const forget = useCallback(() => {
    sent.current = null;
    setIntent(null);
  }, []);

  return { intent, busy, refusal, begin, forget };
}
