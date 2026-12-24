import { matchLanguage, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { getLocales } from "expo-localization";
import { useState } from "react";

import { LanguageChoice, ThemeChoice } from "@/components/settings/look";
import { deviceLanguage } from "@/lib/language";

import { Moment } from "./moment";
import { StepFrame } from "./step";

/**
 * This phone's language and look, the Settings controls in the welcome's frame. The language starts
 * as the phone's own when Novogent speaks it, else English, and the line under it says which.
 */
export function LookStep({ onContinue }: { onContinue: () => void }) {
  const { t, i18n } = useTranslation();
  const [found] = useState(
    () => matchLanguage(getLocales().map((locale) => locale.languageTag)) !== null,
  );
  const picked = i18n.language !== deviceLanguage();
  return (
    <StepFrame
      title={t("onboarding.look.title")}
      body={t("onboarding.look.body")}
      footer={
        <Button testID="continue" variant="primary" size="lg" onPress={onContinue}>
          {t("onboarding.look.continue")}
        </Button>
      }
    >
      <Moment delay={100} className="gap-6">
        <ListGroup
          footer={
            picked ? undefined : t(found ? "onboarding.look.detected" : "onboarding.look.fallback")
          }
        >
          <LanguageChoice />
        </ListGroup>
        <ListGroup title={t("settings.appearance.title")} footer={t("settings.appearance.note")}>
          <Row title={t("settings.appearance.theme")} trailing={<ThemeChoice />} />
          <Row title={t("settings.appearance.textSize")} subtitle={t("phone.settings.textSize")} />
        </ListGroup>
      </Moment>
    </StepFrame>
  );
}
