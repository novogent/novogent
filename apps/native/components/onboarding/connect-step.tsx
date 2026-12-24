import type { SetupState } from "@novogent/api/schemas/setup";
import { useApi, useConnectCheck, useConnectWays } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import {
  Cpu,
  KeyRound,
  type LucideIcon,
  Server,
  TriangleAlert,
  UserRound,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { WayCard } from "@/components/settings/add-service";
import { KeyPanel } from "@/components/settings/key-panel";
import { ServerPanel } from "@/components/settings/server-panel";
import { SignInPanel } from "@/components/settings/sign-in-panel";

import { LocalPanel } from "./local-panel";
import { Moment } from "./moment";
import { useWelcomeDevice } from "./setup";
import { StepFrame } from "./step";

type Way = "account" | "key" | "server" | "local";

/**
 * "Connect a model": the ways Settings offers, as cards with one open at a time. Once a service is
 * connected the step asks Hermes whether the main Bot can now think with it, and moves on only when
 * it can; Skip leaves it for Settings.
 */
export function ConnectStep({ state }: { state: SetupState }) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const ink = String(useCSSVariable("--color-ink-2"));
  const ways = useConnectWays("primary");
  const local = useQuery({
    ...orpc.localModels.overview.queryOptions({ input: { home: "primary" } }),
    meta: { ownErrorState: true },
  });
  const [picked, setPicked] = useState<Way | null | undefined>(undefined);
  const { checking, problem, connected, skip } = useConnectCheck(state, useWelcomeDevice());
  const opened =
    picked !== undefined ? picked : ways.data && ways.data.signIns.length === 0 ? "key" : "account";

  const done = (name: string) => void connected(name);
  const cards: { way: Way; icon: LucideIcon; panel: ReactNode }[] = ways.data
    ? [
        {
          way: "account",
          icon: UserRound,
          panel: (
            <SignInPanel
              ways={ways.data.signIns}
              terminal={ways.data.terminal}
              onConnected={done}
            />
          ),
        },
        {
          way: "key",
          icon: KeyRound,
          panel: <KeyPanel ways={ways.data.keys} notHere={ways.data.notHere} onConnected={done} />,
        },
        { way: "server", icon: Server, panel: <ServerPanel onConnected={done} /> },
        ...(local.data?.supported
          ? [
              {
                way: "local" as const,
                icon: Cpu,
                panel: <LocalPanel mainName={state.main.name} onConnected={done} />,
              },
            ]
          : []),
      ]
    : [];

  return (
    <StepFrame
      title={t("onboarding.connect.title")}
      body={t("onboarding.connect.body")}
      onSkip={checking ? undefined : skip}
      status={
        checking ? (
          <View
            accessible
            accessibilityLiveRegion="polite"
            className="mt-2 flex-row items-center justify-center gap-2"
          >
            <ActivityIndicator size="small" color={ink} />
            <Text size="subhead" tone="ink-2">
              {t("onboarding.connect.checking")}
            </Text>
          </View>
        ) : problem ? (
          <Notice tone="danger" icon={TriangleAlert}>
            {problem}
          </Notice>
        ) : null
      }
    >
      {ways.isError ? (
        <LoadError message={t("accounts.ways.loadError")} onRetry={() => void ways.refetch()} />
      ) : cards.length === 0 ? (
        <ListSkeleton rows={3} />
      ) : (
        <View
          pointerEvents={checking ? "none" : "auto"}
          accessibilityElementsHidden={checking}
          importantForAccessibility={checking ? "no-hide-descendants" : "auto"}
        >
          <Moment className="gap-2">
            {cards.map((card) => (
              <WayCard
                key={card.way}
                id={`welcome-way-${card.way}`}
                icon={card.icon}
                title={t(`accounts.ways.${card.way}`)}
                body={t(`accounts.ways.${card.way}Body`)}
                open={opened === card.way}
                onToggle={() => setPicked(opened === card.way ? null : card.way)}
              >
                {card.panel}
              </WayCard>
            ))}
          </Moment>
        </View>
      )}
    </StepFrame>
  );
}
