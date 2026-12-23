import type { Onboarding, OnboardingStep } from "@novogent/api/schemas/setup";
import { nextOnboardingStep } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { toast } from "sonner";

import { ButtonRow, LinkRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { client, orpc } from "@/utils/orpc";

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
  const queryClient = useQueryClient();
  const queryKey = orpc.setup.onboarding.queryKey();
  const setup = useQuery({
    ...orpc.setup.onboarding.queryOptions(),
    meta: { ownErrorState: true },
  });
  const keep = (next: Onboarding | null) => queryClient.setQueryData(queryKey, next);
  const onError = () => void toast.error(t("readiness.onboarding.failed"));
  const start = useMutation({
    mutationFn: () => client.setup.startOnboarding({}),
    onSuccess: (next) => {
      keep(next);
      void navigate({
        to: "/bots/$botId",
        params: { botId: main.id },
        search: { text: t("readiness.onboarding.draft") },
      });
    },
    onError,
  });
  const close = useMutation({
    mutationFn: () => client.setup.closeOnboarding(),
    onSuccess: keep,
    onError,
  });
  if (setup.data === undefined) return null;
  const onboarding = setup.data;
  const running = onboarding?.status === "running";
  const next = onboarding ? nextOnboardingStep(onboarding) : null;
  const finished = onboarding?.steps.every(({ state }) => state === "done") === true;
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
        {onboarding?.steps.map(({ id, state }) => (
          <Row
            key={id}
            id={`onboarding-${id}`}
            icon={<Tile>{ICONS[id]}</Tile>}
            title={t(`readiness.onboarding.steps.${id}`)}
            wrap
            detail={
              state === "open"
                ? running && id === next
                  ? t("readiness.onboarding.next")
                  : null
                : t(`readiness.onboarding.${state}`)
            }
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
