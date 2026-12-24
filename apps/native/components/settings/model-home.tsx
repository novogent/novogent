import { installationChoiceSchema } from "@novogent/api/schemas/enrollment";
import type { ModelScope } from "@novogent/core/queries";
import { useToast } from "@novogent/ui-native/components/toast";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef } from "react";

import { HomeChoice, homeOf, useHomeChoice } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";

/** An absent target opens the primary. An invalid target must never send a write there. */
export function modelSearch(search: { home?: unknown }): { home?: string } {
  return search.home === undefined ? {} : { home: installationChoiceSchema.parse(search.home) };
}

/** The primary needs no search parameter on a single-computer installation. */
export function homeSearch(home: string): { home?: string } {
  return home === "primary" ? {} : { home };
}

export function useBotModelSearch(botId: string) {
  const { roster } = useShell();
  const bot = roster.rows.find((row) => row.id === botId)?.bot;
  return bot ? homeSearch(homeOf(bot)) : null;
}

const Target = createContext("primary");

/** The computer whose accounts the screen shows. Onboarding and company memory name none. */
export function useModelHome(): ModelScope {
  const home = useContext(Target);
  const tell = useToast();
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return useMemo(() => {
    // What a computer the person has left still answers says nothing on the next one's page.
    const say = (text: string) => {
      if (here.current) tell({ text });
    };
    return {
      home,
      toast: {
        success: (message, options) =>
          say([message, options?.description].filter(Boolean).join(" ")),
        error: say,
      },
    };
  }, [home, tell]);
}

export function useModelBot() {
  const { home } = useModelHome();
  const { roster } = useShell();
  return roster.rows.find(
    ({ bot }) =>
      homeOf(bot) === home &&
      bot.profileName === "default" &&
      (home !== "primary" || bot.isDefault),
  )?.bot;
}

export function ModelHome({
  home = "primary",
  onChange,
  children,
}: {
  home: string | undefined;
  onChange: (home: string) => void;
  children: ReactNode;
}) {
  const choice = useHomeChoice(home);
  return (
    <>
      <HomeChoice id="model-home" choice={choice} onChange={onChange} />
      {choice.available ? (
        // One mounted computer owns its forms, sign-in, downloads and the notices they raise.
        <Target key={home} value={home}>
          {children}
        </Target>
      ) : null}
    </>
  );
}
