import {
  CALL_MODES,
  type CallMode,
  type LiveEngine,
  type LiveStatus,
} from "@novogent/api/schemas/voice";
import { useTranslation } from "@novogent/i18n";
import { Spinner } from "@novogent/ui/components/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { toast } from "sonner";

import { orpc } from "@/utils/orpc";

import { clearLiveGrants } from "./live/voice-live-grant";

const engineOf = (mode: CallMode): LiveEngine | null =>
  mode === "auto" || mode === "chained" ? null : mode;

/** The engine a row names when its keys cannot start it; turn by turn and automatic always can. */
function blocked(status: LiveStatus, mode: CallMode): LiveEngine | null {
  const engine = engineOf(mode);
  return engine && !status.engines.find((row) => row.engine === engine)?.available ? engine : null;
}

/** The scope switch stays locked until a voice or call choice has finished saving. */
export function useCallModeChoice(name: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation(
    orpc.voice.live.choose.mutationOptions({
      onSuccess: ({ ok }, input) => {
        clearLiveGrants();
        void queryClient.invalidateQueries({
          queryKey: input.everyBot
            ? orpc.voice.live.status.key()
            : orpc.voice.live.status.key({ input: { botId: input.botId } }),
        });
        if (!ok) {
          toast.error(t(input.everyBot ? "voice.calls.partial" : "voice.calls.failed"));
          return;
        }
        const mode = t(`voice.calls.modes.${input.mode}`);
        toast(t(input.everyBot ? "voice.calls.savedAll" : "voice.calls.saved", { mode, name }));
      },
      onError: () => toast.error(t("voice.calls.failed")),
    }),
  );
}

/** Availability and the current mode always describe the named Bot, even when applying to all. */
export function CallModes({
  botId,
  name,
  everyBot,
  disabled,
  choose,
}: {
  botId: string;
  name: string;
  everyBot: boolean;
  disabled: boolean;
  choose: ReturnType<typeof useCallModeChoice>;
}) {
  const { t } = useTranslation();
  const status = useQuery({
    ...orpc.voice.live.status.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  if (!status.data) return null;
  const live = status.data;

  return (
    <section aria-labelledby="call-modes" className="space-y-2 pt-3">
      <h3 id="call-modes" className="px-4 text-footnote font-semibold text-ink-2">
        {t("voice.calls.title")}
      </h3>
      <ul className="card overflow-hidden">
        {CALL_MODES.map((mode) => {
          const chosen = live.selected === mode;
          const needs = blocked(live, mode);
          const busy = choose.isPending && choose.variables?.mode === mode;
          return (
            <li key={mode} className="not-first:separator-t" data-call-mode={mode}>
              <button
                type="button"
                onClick={() => (!chosen || everyBot) && choose.mutate({ botId, everyBot, mode })}
                disabled={disabled || needs !== null}
                aria-current={chosen || undefined}
                className="flex min-h-15 w-full items-center gap-3 px-4 py-2.5 text-start transition-colors select-none hover:bg-fill-2 focus-visible:-outline-offset-2 disabled:hover:bg-transparent"
              >
                <span className="min-w-0 flex-1">
                  <span className={`block text-body ${needs ? "text-ink-2" : ""}`}>
                    {t(`voice.calls.modes.${mode}`)}
                  </span>
                  <span className="block text-footnote text-pretty text-ink-2">
                    {needs ? t(`voice.calls.needs.${needs}`) : t(`voice.calls.notes.${mode}`)}
                  </span>
                </span>
                {busy ? (
                  <Spinner className="size-5 text-ink-2" />
                ) : chosen ? (
                  <Check
                    aria-label={t("voice.sheet.inUse")}
                    className="size-5 shrink-0 text-accent"
                  />
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="px-4 text-footnote text-pretty text-ink-2">
        {t("voice.calls.now", { name, mode: t(`voice.calls.modes.${live.mode}`) })}
      </p>
    </section>
  );
}
