import {
  AVATAR_EXPRESSIONS,
  type AvatarExpression,
  EXPRESSION_GROUPS,
  type ExpressionGroup,
  MOMENT_EXPRESSIONS,
} from "@novogent/avatar";
import { useTranslation } from "@novogent/i18n";
import { BOT_STATES, type BotFaceState } from "@novogent/tokens";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Select } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import { useMemo } from "react";
import { View } from "react-native";

import { Card, type LookProps, ResetLink } from "./parts";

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
        {GROUPS.map((group) => (
          <View key={group} className="gap-1.5">
            <Text size="footnote" tone="ink-2">
              {t(`avatar.groups.${group}`)}
            </Text>
            <View className="flex-row flex-wrap gap-1.5">
              {EXPRESSION_GROUPS[group].map((expression) => (
                <Pressable
                  key={expression}
                  testID={`expression-${expression}`}
                  accessibilityLabel={t(`avatar.plays.${expression}`)}
                  onPress={() => onPlay(expression)}
                  className="min-h-control-md justify-center rounded-full bg-fill-1 px-3.5"
                >
                  <Text size="subhead">{t(`avatar.plays.${expression}`)}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </Card>

      <ListGroup
        title={t("avatar.expressions.moments")}
        footer={t("avatar.expressions.momentsNote")}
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
        {BOT_STATES.map((moment) => {
          const usual = MOMENT_EXPRESSIONS[moment];
          const chosen = look.moments[moment];
          const value = chosen && chosen !== usual ? chosen : "usual";
          return (
            <Select<AvatarExpression | "usual">
              key={moment}
              label={t(`avatar.moments.${moment}`)}
              value={value}
              options={[
                {
                  value: "usual",
                  label: t(`avatar.plays.${usual}`),
                  detail: t("avatar.expressions.usual"),
                },
                ...choices.filter((choice) => choice.value !== usual),
              ]}
              onChange={(expression) => choose(moment, expression)}
              trigger={(open) => (
                <Row
                  testID={`moment-${moment}`}
                  title={t(`avatar.moments.${moment}`)}
                  detail={t(`avatar.plays.${value === "usual" ? usual : value}`)}
                  opens
                  onPress={open}
                />
              )}
            />
          );
        })}
      </ListGroup>
    </>
  );
}
