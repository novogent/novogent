import type { Bot } from "@novogent/api/schemas/bots";
import { modelHomeSchema } from "@novogent/api/schemas/models";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Select, type SelectOption } from "@novogent/ui/components/select";
import { createContext, useContext, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { toast } from "sonner";

import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

/** An absent target opens the primary. An invalid target must never send a write there. */
export function modelSearch(search: Record<string, unknown>): { home?: string } {
  return search.home === undefined ? {} : { home: modelHomeSchema.parse(search.home) };
}

/** The primary needs no search parameter on a single-computer installation. */
export function homeSearch(home: string) {
  return home === "primary" ? {} : { home };
}

export function modelHomeOf(bot: Bot): string {
  return bot.machine && !bot.machine.primary ? bot.machine.id : "primary";
}

export function useBotModelSearch(botId: string) {
  const { roster } = useShell();
  const bot = roster.rows.find((row) => row.id === botId)?.bot;
  return bot ? homeSearch(modelHomeOf(bot)) : null;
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
      modelHomeOf(bot) === home &&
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
  const { t } = useTranslation();
  const { roster } = useShell();
  const machines = useBotMachines();
  const options = new Map<string, SelectOption<string>>();
  options.set("primary", { value: "primary", label: t("roster.machine.primary") });
  for (const { bot } of roster.rows) {
    const machine = machines.get(bot.id);
    if (!machine) continue;
    const value = modelHomeOf(bot);
    options.set(value, { value, label: machine.label, detail: machine.status ?? undefined });
  }
  const selected = options.get(home);
  const missing = t("accounts.machine.missing", { id: home.slice(-6) });
  return (
    <>
      {options.size > 1 ? (
        <div className="max-w-80 space-y-1.5">
          <label htmlFor="model-home" className="block px-1 text-footnote font-medium text-ink-2">
            {t("accounts.machine.label")}
          </label>
          <Select
            id="model-home"
            name="model-home"
            value={selected?.value ?? null}
            placeholder={missing}
            options={[...options.values()]}
            onValueChange={onChange}
          />
        </div>
      ) : null}
      {!selected && roster.status === "loading" ? (
        <ListSkeleton rows={2} />
      ) : !selected ? (
        <Notice
          tone="warning"
          action={
            options.size === 1 ? (
              <Button size="sm" onClick={() => onChange("primary")}>
                {t("roster.machine.primary")}
              </Button>
            ) : null
          }
        >
          {missing}
        </Notice>
      ) : selected.detail || (home !== "primary" && roster.status !== "ready") ? (
        <LoadError message={selected.detail ?? t("accounts.loadError")} onRetry={roster.retry} />
      ) : (
        <SelectedHome key={home} home={home}>
          {children}
        </SelectedHome>
      )}
    </>
  );
}
