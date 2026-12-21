import { WORKSPACE_PURPOSES, type WorkspacePurpose } from "@novogent/api/schemas/setup";
import { useTranslation } from "@novogent/i18n";
import {
  BriefcaseBusiness,
  Building2,
  CalendarCheck,
  GraduationCap,
  MessageCircleMore,
  type LucideIcon,
} from "lucide-react";

import { ButtonRow, ListGroup, Tile } from "@/components/settings/list";

import { StepFrame } from "./step";

const icons: Record<WorkspacePurpose, LucideIcon> = {
  personal: CalendarCheck,
  study: GraduationCap,
  freelance: BriefcaseBusiness,
  company: Building2,
  custom: MessageCircleMore,
};

/** Choosing a starting point opens a conversation. Skip leaves the first message to the owner. */
export function PurposeStep({
  onChoose,
}: {
  onChoose: (purpose: WorkspacePurpose | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <StepFrame
      title={t("onboarding.purpose.title")}
      body={t("onboarding.purpose.body")}
      onSkip={() => onChoose(null)}
    >
      <div className="ng-onboarding-rise space-y-2">
        {WORKSPACE_PURPOSES.map((purpose) => {
          const Icon = icons[purpose];
          return (
            <ListGroup key={purpose} size="lg">
              <ButtonRow
                id={`welcome-purpose-${purpose}`}
                icon={
                  <Tile>
                    <Icon />
                  </Tile>
                }
                title={t(`onboarding.purpose.${purpose}.title`)}
                subtitle={t(`onboarding.purpose.${purpose}.body`)}
                wrap
                chevron
                onClick={() => onChoose(purpose)}
              />
            </ListGroup>
          );
        })}
      </div>
    </StepFrame>
  );
}
