import type { SetupState } from "@novogent/api/schemas/setup";
import { useTranslation } from "@novogent/i18n";
import { DEFAULT_BOT_HUE } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import type { UseQueryResult } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { BotFace } from "@/components/bot-face";

import { welcomeGo } from "./setup";
import { Scene, StepTitle } from "./step";

/** When the wait gets a word of reassurance; the working face is the only progress shown. */
const SLOW_MS = 20_000;

/**
 * A step's wait while the server asks Hermes what is still missing: a working face that turns to an
 * error, with what happened and what to do, when Hermes does not answer.
 */
export function SetupWait({ setup }: { setup: UseQueryResult<SetupState> }) {
  const { t } = useTranslation();
  const failed = setup.isError;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (failed) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [failed]);
  return (
    <Scene
      footer={
        failed ? (
          <>
            <Button
              testID="retry"
              variant="primary"
              size="lg"
              busy={setup.isFetching}
              onPress={() => void setup.refetch()}
            >
              {t("onboarding.ready.retry")}
            </Button>
            <Button testID="later" variant="quiet" size="lg" onPress={() => welcomeGo("home")}>
              {t("onboarding.ready.later")}
            </Button>
          </>
        ) : null
      }
    >
      <BotFace
        botId="default"
        hue={DEFAULT_BOT_HUE}
        size={104}
        state={failed ? "error" : "working"}
      />
      <StepTitle className="mt-10">
        {failed ? t("onboarding.ready.failedTitle") : t("onboarding.ready.title")}
      </StepTitle>
      <Text tone="ink-2" accessibilityLiveRegion="polite" className="mt-2 text-center">
        {failed
          ? t("onboarding.ready.failedBody")
          : slow
            ? t("onboarding.ready.slow")
            : t("onboarding.ready.body")}
      </Text>
    </Scene>
  );
}
