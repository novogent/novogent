import {
  AVATAR_EXPRESSIONS,
  EXPRESSION_GROUPS,
  MOMENT_EXPRESSIONS,
  type AvatarExpression,
  type ExpressionGroup,
} from "@novogent/avatar";
import { useTranslation } from "@novogent/i18n";
import { BOT_STATES, type BotFaceState } from "@novogent/tokens";
import { Select } from "@novogent/ui/components/select";
import { useId, useMemo } from "react";

import { Card, ResetLink, type LookProps } from "./parts";

const GROUPS = Object.keys(EXPRESSION_GROUPS) as ExpressionGroup[];

/**
 * Everything the face can play, each a press away from being seen on the preview, and which one
 * the Bot plays at each moment of its work.
 */
export function ExpressionsSection({
  look,
  onLook,
  onPlay,
}: LookProps & { onPlay: (expression: AvatarExpression) => void }) {
  const { t } = useTranslation();
  const id = useId();
  const choices = useMemo(
    () =>
      AVATAR_EXPRESSIONS.map((expression) => ({
        value: expression,
        label: t(`avatar.plays.${expression}`),
      })),
    [t],
  );
  const choose = (moment: BotFaceState, expression: AvatarExpression | "usual") => {
    const { [moment]: _, ...others } = look.moments;
    onLook({
      ...look,
      moments: expression === "usual" ? others : { ...others, [moment]: expression },
    });
    onPlay(expression === "usual" ? MOMENT_EXPRESSIONS[moment] : expression);
  };
  return (
    <>
      <Card title={t("avatar.expressions.try")}>
        {() => (
          <div className="space-y-3.5">
            {GROUPS.map((group) => (
              <div key={group} role="group" aria-labelledby={`${id}-${group}`}>
                <p id={`${id}-${group}`} className="mb-1.5 text-footnote text-ink-2">
                  {t(`avatar.groups.${group}`)}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {EXPRESSION_GROUPS[group].map((expression) => (
                    <button
                      key={expression}
                      type="button"
                      data-expression={expression}
                      onClick={() => onPlay(expression)}
                      className="pressable h-11 rounded-full bg-fill-1 px-3.5 text-subhead select-none hover:bg-fill-2 compact:h-8 compact:px-3"
                    >
                      {t(`avatar.plays.${expression}`)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title={t("avatar.expressions.moments")}
        note={t("avatar.expressions.momentsNote")}
        aside={
          Object.keys(look.moments).length > 0 ? (
            <ResetLink
              name="reset-moments"
              label={t("avatar.expressions.resetMoments")}
              onReset={() => onLook({ ...look, moments: {} })}
            />
          ) : null
        }
      >
        {() => (
          <ul className="space-y-2">
            {BOT_STATES.map((moment) => {
              const usual = MOMENT_EXPRESSIONS[moment];
              const chosen = look.moments[moment];
              return (
                <li key={moment} className="flex items-center gap-3">
                  <span id={`${id}-at-${moment}`} className="min-w-0 flex-1 text-subhead">
                    {t(`avatar.moments.${moment}`)}
                  </span>
                  <div className="w-[55%] flex-none">
                    <Select<AvatarExpression | "usual">
                      name={`moment-${moment}`}
                      aria-labelledby={`${id}-at-${moment}`}
                      value={chosen && chosen !== usual ? chosen : "usual"}
                      options={[
                        {
                          value: "usual",
                          label: t(`avatar.plays.${usual}`),
                          detail: t("avatar.expressions.usual"),
                        },
                        ...choices.filter(({ value }) => value !== usual),
                      ]}
                      onValueChange={(expression) => choose(moment, expression)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
