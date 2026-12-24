import { WORKSPACE_PURPOSES, type WorkspacePurpose } from "@novogent/api/schemas/setup";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import {
  BriefcaseBusiness,
  Building2,
  CalendarCheck,
  GraduationCap,
  type LucideIcon,
  MessageCircleMore,
} from "lucide-react-native";

import { Moment } from "./moment";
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
      <Moment className="gap-2">
        {WORKSPACE_PURPOSES.map((purpose) => (
          <ListGroup key={purpose}>
            <Row
              testID={`welcome-purpose-${purpose}`}
              leading={<Tile icon={icons[purpose]} />}
              title={t(`onboarding.purpose.${purpose}.title`)}
              subtitle={t(`onboarding.purpose.${purpose}.body`)}
              opens
              onPress={() => onChoose(purpose)}
            />
          </ListGroup>
        ))}
      </Moment>
    </StepFrame>
  );
}
