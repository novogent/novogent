import { installationChoiceSchema } from "@novogent/api/schemas/enrollment";
import { createContext, useContext, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { toast } from "sonner";

import { HomeChoice, homeOf, useHomeChoice } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";

/** An absent target opens the primary. An invalid target must never send a write there. */
export function modelSearch(search: Record<string, unknown>): { home?: string } {
  return search.home === undefined ? {} : { home: installationChoiceSchema.parse(search.home) };
}

/** The primary needs no search parameter on a single-computer installation. */
export function homeSearch(home: string) {
  return home === "primary" ? {} : { home };
}

export function useBotModelSearch(botId: string) {
  const { roster } = useShell();
  const bot = roster.rows.find((row) => row.id === botId)?.bot;
  return bot ? homeSearch(homeOf(bot)) : null;
}

interface ModelScope {
  home: string;
  toast: {
    success: (message: string, options?: { description?: string }) => void;
    error: (message: string) => void;
  };
}

// Onboarding and company memory use the primary without a machine chooser.
const Target = createContext<ModelScope>({ home: "primary", toast });

export function useModelHome() {
  return useContext(Target);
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

/** One mounted selection owns its forms, sign-in, downloads and the notices they can raise. */
function SelectedHome({ home, children }: { home: string; children: ReactNode }) {
  const active = useRef(false);
  const notices = useRef(new Set<string | number>());
  useLayoutEffect(() => {
    active.current = true;
    const ids = notices.current;
    return () => {
      active.current = false;
      for (const id of ids) toast.dismiss(id);
      ids.clear();
    };
  }, []);
  const scope = useMemo<ModelScope>(
    () => ({
      home,
      toast: {
        success: (message, options) => {
          if (active.current) notices.current.add(toast.success(message, options));
        },
        error: (message) => {
          if (active.current) notices.current.add(toast.error(message));
        },
      },
    }),
    [home],
  );
  return <Target value={scope}>{children}</Target>;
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
      <HomeChoice id="model-home" choice={choice} onChange={onChange} className="max-w-80" />
      {choice.available ? (
        <SelectedHome key={home} home={home}>
          {children}
        </SelectedHome>
      ) : null}
    </>
  );
}
