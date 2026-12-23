import { BOT_NAME_MAX } from "@novogent/api/schemas/bots";
import { botNameIssue, type BotDraft } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { useState, type CSSProperties } from "react";

import { BotFace } from "@/components/bot-face";

import { StepFrame } from "./step";

const rise = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

/** Asks the owner what the main Bot is called. Its own suggestion is filled in; Skip keeps it. */
export function NameStep({
  botId,
  draft,
  onName,
}: {
  botId: string;
  draft: BotDraft;
  onName: (name: string) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(draft.name);

  return (
    <StepFrame
      title={t("onboarding.name.title")}
      body={t("onboarding.name.body")}
      onSkip={() => onName(draft.name)}
    >
      <form
        className="flex flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          if (botNameIssue(name) === null) onName(name.trim());
        }}
      >
        <div className="ng-onboarding-rise flex flex-col items-center gap-6" style={rise(100)}>
          <BotFace
            botId={botId}
            hue={draft.hue}
            size={96}
            state="idle"
            look={draft.avatar ?? undefined}
          />
          <div className="w-full">
            <Field label={t("botEditor.name")}>
              {({ id }) => (
                <Input
                  id={id}
                  name="bot-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={BOT_NAME_MAX}
                  autoComplete="off"
                  autoCapitalize="words"
                  spellCheck={false}
                />
              )}
            </Field>
          </div>
        </div>
        <div className="ng-onboarding-rise mt-auto pt-8 md:pt-10" style={rise(150)}>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            name="continue"
            disabled={botNameIssue(name) !== null}
          >
            {t("onboarding.look.continue")}
          </Button>
        </div>
      </form>
    </StepFrame>
  );
}
