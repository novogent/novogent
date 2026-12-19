import { matchLanguage, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useState, type CSSProperties } from "react";

import { ListGroup, Row } from "@/components/settings/list";
import { LanguageChoice, TextSizeChoice, ThemeChoice } from "@/components/settings/look";
import { storedLanguage, useLanguage } from "@/components/settings/preferences";

import { StepFrame } from "./step";

const rise = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

/**
 * This device's language and look, the Settings controls in the welcome's frame. The language
 * starts as the device's own when Novogent speaks it, else English, and the line under it says
 * which. Continue keeps the language on screen as the person's choice, so their account takes it.
 */
export function LookStep({ onContinue }: { onContinue: () => void }) {
  const { t } = useTranslation();
  const [language, setLanguage] = useLanguage();
  const [found] = useState(() => matchLanguage(navigator.languages) !== null);
  const picked = storedLanguage() !== null;

  return (
    <StepFrame title={t("onboarding.look.title")} body={t("onboarding.look.body")}>
      <div className="ng-onboarding-rise space-y-6" style={rise(100)}>
        <ListGroup
          footer={
            picked ? null : t(found ? "onboarding.look.detected" : "onboarding.look.fallback")
          }
        >
          <Row
            title={t("settings.language.title")}
            trailing={<LanguageChoice id="welcome-language" />}
          />
        </ListGroup>
        <ListGroup title={t("settings.appearance.title")} footer={t("settings.appearance.note")}>
          <Row title={t("settings.appearance.theme")} trailing={<ThemeChoice />} />
          <Row title={t("settings.appearance.textSize")} trailing={<TextSizeChoice />} />
        </ListGroup>
      </div>
      <div className="ng-onboarding-rise mt-auto pt-8 md:pt-10" style={rise(150)}>
        <Button
          variant="primary"
          size="lg"
          name="continue"
          onClick={() => {
            setLanguage(language);
            onContinue();
          }}
        >
          {t("onboarding.look.continue")}
        </Button>
      </div>
    </StepFrame>
  );
}
