import type { OnboardingStep } from "@novogent/api/schemas/setup";
import { useOnboardingProgress } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import {
  Brain,
  Briefcase,
  type LucideIcon,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react-native";

import { go } from "@/lib/go";

const ICONS: Record<OnboardingStep, LucideIcon> = {
  preferences: SlidersHorizontal,
  firstWork: Briefcase,
  team: Users,
  memory: Brain,
  safety: ShieldCheck,
};

/**
 * The owner's setup with the main Bot at the top of Settings' Setup: the steps the Bot goes through
 * in chat and how each stands, closing it, and starting it where none runs.
 */
export function OnboardingProgress({ main }: { main: { id: string; name: string } }) {
  const { t } = useTranslation();
  const chat = () =>
    go(`/bots/${main.id}?text=${encodeURIComponent(t("readiness.onboarding.draft"))}`);
  const setup = useOnboardingProgress(chat);
  if (!setup.ready) return null;
  const { onboarding, running, finished, start, close } = setup;
  return (
    <ListGroup
      title={t("readiness.onboarding.title", { main: main.name })}
      aside={
        running ? (
          <Button
            testID="close-onboarding"
            variant="quiet"
            size="sm"
            busy={close.isPending}
            onPress={() => close.mutate()}
          >
            {t("readiness.onboarding.close")}
          </Button>
        ) : null
      }
      footer={running ? t("readiness.onboarding.footer", { main: main.name }) : undefined}
    >
      {onboarding?.steps.map((step) => (
        <Row
          key={step.id}
          testID={`onboarding-${step.id}`}
          leading={<Tile icon={ICONS[step.id]} />}
          title={t(`readiness.onboarding.steps.${step.id}`)}
          detail={setup.detail(step) ?? undefined}
        />
      ))}
      {running ? (
        <Row
          testID="onboarding-continue"
          leading={<Tile icon={MessageCircle} />}
          title={t("readiness.onboarding.continue")}
          opens
          onPress={chat}
        />
      ) : finished ? null : (
        <Row
          testID="onboarding-start"
          leading={<Tile icon={onboarding ? RotateCcw : MessageCircle} />}
          title={t(onboarding ? "readiness.onboarding.again" : "readiness.onboarding.start")}
          subtitle={t("readiness.onboarding.startLine", { main: main.name })}
          disabled={start.isPending}
          opens
          onPress={() => start.mutate()}
        />
      )}
    </ListGroup>
  );
}
