import type { OnboardingStep } from "@novogent/api/schemas/setup";
import { useOnboardingProgress } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useNavigate } from "@tanstack/react-router";
import {
  Brain,
  Briefcase,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";

import { ButtonRow, LinkRow, ListGroup, Row, Tile } from "@/components/settings/list";

const ICONS: Record<OnboardingStep, ReactNode> = {
  preferences: <SlidersHorizontal />,
  firstWork: <Briefcase />,
  team: <Users />,
  memory: <Brain />,
  safety: <ShieldCheck />,
};

/**
 * The owner's setup with the main Bot at the top of Settings' Setup: the steps the Bot goes through
 * in chat and how each stands, closing it, and starting it where none runs.
 */
export function OnboardingProgress({ main }: { main: { id: string; name: string } }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setup = useOnboardingProgress(() => {
    void navigate({
      to: "/bots/$botId",
      params: { botId: main.id },
      search: { text: t("readiness.onboarding.draft") },
    });
  });
  if (!setup.ready) return null;
  const { onboarding, running, finished, start, close } = setup;
  return (
    <div id="onboarding-progress" data-status={onboarding?.status ?? "none"}>
      <ListGroup
        title={t("readiness.onboarding.title", { main: main.name })}
        aside={
          running ? (
            <Button
              variant="quiet"
              size="sm"
              name="close-onboarding"
              busy={close.isPending}
              onClick={() => close.mutate()}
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
            id={`onboarding-${step.id}`}
            icon={<Tile>{ICONS[step.id]}</Tile>}
            title={t(`readiness.onboarding.steps.${step.id}`)}
            wrap
            detail={setup.detail(step)}
          />
        ))}
        {running ? (
          <LinkRow
            id="onboarding-continue"
            to="/bots/$botId"
            params={{ botId: main.id }}
            search={{ text: t("readiness.onboarding.draft") }}
            icon={
              <Tile>
                <MessageCircle />
              </Tile>
            }
            title={t("readiness.onboarding.continue")}
          />
        ) : finished ? null : (
          <ButtonRow
            id="onboarding-start"
            onClick={() => start.mutate()}
            disabled={start.isPending}
            chevron
            icon={<Tile>{onboarding ? <RotateCcw /> : <MessageCircle />}</Tile>}
            title={t(onboarding ? "readiness.onboarding.again" : "readiness.onboarding.start")}
            subtitle={t("readiness.onboarding.startLine", { main: main.name })}
            wrap
          />
        )}
      </ListGroup>
    </div>
  );
}
