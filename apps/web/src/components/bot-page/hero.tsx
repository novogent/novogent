import type { Bot } from "@novogent/api/schemas/bots";
import { prettyModel } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import type { BotFaceState } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { ChevronDown } from "lucide-react";
import type { Ref } from "react";

import { BotFace } from "@/components/bot-face";
import { ModelSource } from "@/components/model/model-source";

/**
 * Who the Bot is: its live face in its own soft light, its name, what it is for (or, while it
 * works, what it is doing) and the model it thinks with, which a tap changes.
 */
export function BotHero({
  bot,
  hue,
  state,
  activity,
  model,
  modelPending,
  titleRef,
  onModel,
}: {
  bot: Bot;
  hue: number;
  state: BotFaceState;
  /** What the Bot is doing right now, in the person's words, while it works. */
  activity?: string;
  model: string | null;
  modelPending: boolean;
  titleRef: Ref<HTMLHeadingElement>;
  /** Absent for a person who does not manage the Bot; the model is then not shown. */
  onModel?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const busy = state === "thinking" || state === "working" || state === "waiting";
  const role = bot.description || t(bot.isDefault ? "botPage.mainBot" : "botPage.yourBot");
  const stateWords = t(`botState.${state}`);
  return (
    <section className="flex flex-col items-center px-5 text-center">
      <div className="relative grid place-items-center">
        <BotFace
          botId={bot.id}
          hue={hue}
          size={104}
          state={state}
          label={t("botPage.face", { name: bot.name, state: stateWords })}
          className="relative animate-pop"
        />
      </div>
      <h1
        ref={titleRef}
        className="mt-5 max-w-full font-heading text-large text-balance [overflow-wrap:anywhere]"
      >
        {bot.name}
      </h1>
      <p
        key={busy ? "busy" : "role"}
        aria-live="polite"
        className={`mt-1 min-h-5.5 max-w-80 animate-fade text-subhead text-balance ${busy ? (state === "waiting" ? "font-medium text-accent" : "text-shimmer") : "text-ink-2"}`}
      >
        {busy ? (state === "working" && activity ? activity : stateWords) : role}
      </p>
      {onModel ? (
        <Button
          size="sm"
          onClick={onModel}
          aria-label={
            model ? t("botPage.model", { model: prettyModel(model) }) : t("botPage.chooseModel")
          }
          className="mt-3.5 max-w-full gap-1 ps-3.5 pe-2.5 text-ink-2 hover:text-ink"
        >
          {model ? (
            <span className="truncate">{prettyModel(model)}</span>
          ) : modelPending ? (
            <span aria-hidden className="h-2.5 w-20 rounded-full bg-fill-3" />
          ) : (
            <span>{t("botPage.chooseModel")}</span>
          )}
          <ChevronDown className="text-ink-3" strokeWidth={2.25} aria-hidden />
        </Button>
      ) : null}
      {onModel ? <ModelSource botId={bot.id} /> : null}
    </section>
  );
}
