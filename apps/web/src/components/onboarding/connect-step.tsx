import type { SetupState } from "@novogent/api/schemas/setup";
import { firstMissing, withSkipped } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Spinner } from "@novogent/ui/components/spinner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Cpu, KeyRound, Server, UserRound } from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";

import { WayCard } from "@/components/settings/add-service";
import { KeyPanel } from "@/components/settings/key-panel";
import { ServerPanel } from "@/components/settings/server-panel";
import { SignInPanel } from "@/components/settings/sign-in-panel";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { LocalPanel } from "./local-panel";
import { readWelcomeMemory, rememberWelcome, setupQuery, useWelcomeGo } from "./setup";
import { StepFrame } from "./step";

type Way = "account" | "key" | "server" | "local";

/** What the step learned after a service was connected. */
type Check = { kind: "checking" } | { kind: "unusable"; name: string } | { kind: "unreachable" };

/**
 * "Connect a model": the ways Settings offers, as cards with one open at a time. Once a service is
 * connected the step asks Hermes whether the main Bot can now think with it, and moves on only when
 * it can; Skip leaves it for Settings.
 */
export function ConnectStep({ state }: { state: SetupState }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const go = useWelcomeGo();
  const ways = useQuery({
    ...orpc.accounts.ways.queryOptions({ input: { home: "primary" } }),
    meta: { ownErrorState: true },
  });
  const local = useQuery({
    ...orpc.localModels.overview.queryOptions({ input: { home: "primary" } }),
    meta: { ownErrorState: true },
  });
  const [picked, setPicked] = useState<Way | null | undefined>(undefined);
  const [check, setCheck] = useState<Check | null>(null);
  const opened =
    picked !== undefined ? picked : ways.data && ways.data.signIns.length === 0 ? "key" : "account";
  const toggle = (way: Way) => setPicked(opened === way ? null : way);

  const connected = useCallback(
    async (name: string) => {
      setCheck({ kind: "checking" });
      void queryClient.invalidateQueries({
        queryKey: orpc.accounts.key({ input: { home: "primary" } }),
      });
      void queryClient.invalidateQueries({ queryKey: orpc.bots.key() });
      try {
        const next = await queryClient.fetchQuery({ ...setupQuery(), staleTime: 0 });
        if (next.model === "missing") {
          setCheck({ kind: "unusable", name });
          return;
        }
        setCheck(null);
        // Connected here, not skipped: the memory on this device stays as it was.
        go(firstMissing(next, withSkipped(readWelcomeMemory(), "connect")));
      } catch {
        setCheck({ kind: "unreachable" });
      }
    },
    [queryClient, go],
  );

  const skip = () =>
    go(
      firstMissing(
        state,
        rememberWelcome((memory) => withSkipped(memory, "connect")),
      ),
    );

  const status =
    check?.kind === "checking" ? (
      <p
        role="status"
        className="mt-4 flex animate-fade items-center justify-center gap-2 text-subhead text-ink-2"
      >
        <Spinner className="size-4" />
        {t("onboarding.connect.checking")}
      </p>
    ) : check ? (
      <Notice tone="danger" className="mt-4 animate-fade text-start">
        {check.kind === "unreachable"
          ? t("onboarding.connect.unreachable")
          : check.name
            ? t("onboarding.connect.unusable", { name: check.name })
            : t("onboarding.connect.unusableUnnamed")}
      </Notice>
    ) : null;

  const done = (name: string) => void connected(name);
  const cards: { way: Way; icon: ReactNode; panel: ReactNode }[] = ways.data
    ? [
        {
          way: "account",
          icon: <UserRound />,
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
          icon: <KeyRound />,
          panel: <KeyPanel ways={ways.data.keys} notHere={ways.data.notHere} onConnected={done} />,
        },
        {
          way: "server",
          icon: <Server />,
          panel: <ServerPanel onConnected={done} />,
        },
        ...(local.data?.supported
          ? [
              {
                way: "local" as const,
                icon: <Cpu />,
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
      onSkip={check?.kind === "checking" ? undefined : skip}
      status={status}
    >
      {ways.isError ? (
        <LoadError
          message={t("accounts.ways.loadError")}
          retry={t("common.retry")}
          onRetry={() => void ways.refetch()}
        />
      ) : cards.length === 0 ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : (
        <div className="ng-onboarding-rise space-y-2" inert={check?.kind === "checking"}>
          {cards.map((card) => (
            <WayCard
              key={card.way}
              id={`welcome-way-${card.way}`}
              icon={card.icon}
              title={t(`accounts.ways.${card.way}`)}
              body={t(`accounts.ways.${card.way}Body`)}
              open={opened === card.way}
              onToggle={() => toggle(card.way)}
            >
              {card.panel}
            </WayCard>
          ))}
        </div>
      )}
    </StepFrame>
  );
}
